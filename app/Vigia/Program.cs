using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Vigia;

static class Program
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    // Órdenes de consola (pruebas, soporte y laboratorio). Las que abren la interfaz (--tray, --snap, --bench) no están aquí.
    static string CurveSelfTest()
    {
        var log = new List<string>();
        CpuCurve.SelfTest((ok, what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}"));
        return string.Join(Environment.NewLine, log);
    }

    internal static readonly HashSet<string> ConsoleVerbs = ["--apps-history", "--reportes", "--reportes-prueba", "--diag", "--mon-dump", "--apps-plan", "--apps-raw", "--apps-restore", "--apps-run", "--apps-scan", "--autostart", "--dns-clean", "--drivers-check", "--drivers-get", "--drivers-install", "--drivers-verify", "--backup-restore", "--backups", "--game-set", "--bios", "--bios-leer", "--broker", "--broker-hold", "--cpu-curve", "--crashes", "--display-test", "--drift", "--fortnite", "--games-list", "--fps-probe", "--geo-probe", "--disk-direct", "--health", "--hw-bench", "--hw-dump", "--install-check", "--iso", "--lab", "--leftovers-scan", "--latency-probe", "--msdl-probe", "--net", "--net-game", "--nv-check", "--nv-read", "--opt-status", "--optimize", "--original", "--plans", "--probe", "--procs", "--puente-get", "--rates", "--restore-point", "--rig", "--sec", "--selftest", "--sensor-publish", "--sensor-read", "--sensor-service", "--setup-sensors", "--timer-hold", "--simple-plan", "--simple-run", "--startup", "--startup-offall", "--startup-remove", "--startup-set", "--suggest", "--tools-dump", "--tray-dump", "--tweaks-lab", "--undo-retired", "--usb", "--wallpaper", "--wifi-check",
        "--bench", "--bios-max", "--canal", "--puente-temporal", "--restore-test", "--snap", "--speed"];

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length >= 2 && args[0] == "--selftest")
            return SelfTestExit.RunSelfTest(args[1], () => Run(args), Console.Error);
        try { return Run(args); }
        // Un modo de consola con una ruta de salida que no existe no debe quedar como «error de aplicación» en el Visor de eventos.
        catch (Exception e) when (e is IOException or UnauthorizedAccessException && args.Length >= 1 && ConsoleVerbs.Contains(args[0]))
        {
            Console.Error.WriteLine($"{args[0]}: no se pudo escribir la salida: {e.Message}");
            return 2;
        }
    }

    static int Run(string[] args)
    {
        // El selftest aplica y revierte ajustes de prueba y crea copias: nunca en los datos reales del usuario.
        // Va antes de cualquier uso de Settings (su carpeta se fija al cargar la clase).
        if (args.Length >= 2 && args[0] == "--selftest" && string.IsNullOrEmpty(Environment.GetEnvironmentVariable("VIGIA_DATA")))
            Environment.SetEnvironmentVariable("VIGIA_DATA", Path.Combine(Path.GetTempPath(), "vigia-selftest-datos-" + Guid.NewGuid().ToString("N")[..8]));
        // Modo sin ventana para verificación: Vigia.exe --probe salida.json
        // Ayudante con permisos (lo abre la propia Vigia con UAC). Lista cerrada de operaciones; ver Elevation.cs.
        if (args.Length >= 1 && args[0] == "--broker") return Elevation.RunBroker(args);
        // Canal de esta compilación, por código de salida (tools/release.sh no empaqueta una dev): 0 pública, 10 dev.
        if (args.Length == 1 && args[0] == "--canal") return Canal.Dev ? 10 : 0;
        // Lo usa Puente antes de activar una versión nueva: ¿están sus piezas y se pueden leer? Solo lee; no abre ventanas.
        // Servicio «Sensores de Vigia» (lo instala Puente; solo SYSTEM). --sensor-publish es la prueba sin servicio.
        // En la versión pública no existe: rc 2 como cualquier orden desconocida.
        if (args.Length == 1 && args[0] == "--sensor-service") return SensorHost.Enabled ? SensorHost.RunService() : 2;
        if (args.Length == 2 && args[0] == "--sensor-publish" && int.TryParse(args[1], out var pubSecs)) return SensorHost.RunTest(pubSecs);
        if (args.Length >= 1 && args[0] == "--setup-sensors")
        {
            if (!Elevation.IsAdmin || InstallTrust.Problem(AppContext.BaseDirectory) is not null) return 3;
            if (AutoStart.Busy()) return 4; // aplazado: no cargar drivers con un juego abierto
            if (Pawn.Installed()) return 0;
            var ok = Pawn.InstallIfMissing(out var error, asked: true);
            if (error is not null) Console.Error.WriteLine(error);
            return ok ? 0 : 1;
        }
        if (args.Length >= 1 && args[0] == "--install-check") return Updates.InstallCheck();
        if (args.Length >= 2 && args[0] == "--puente-temporal") return Updates.TempPuenteProbe(args[1]);   // baja Puente a %TEMP% como «Actualizar»; no abre nada
        if (args.Length >= 2 && args[0] == "--mon-dump")   // solo lectura: lo que ve el Monitor + todos los sensores. Vigia --mon-dump <salida.json>
        {
            using var t = new Telemetry();
            t.Read(); Thread.Sleep(1500);
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { snapshot = t.Read(), sensors = t.Dump().ToList() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--probe")
        {
            using var t = new Telemetry();
            t.Read(); Thread.Sleep(1200);
            var snap = t.Read();
            File.WriteAllText(args[1], JsonSerializer.Serialize(new
            {
                snapshot = snap, clean = Cleanup.Scan(), health = Health.Scan(t), diag = Diagnostics.Run(),
                optimize = Optimize.Status(analyzeHdd: true), memory = Memory.Status(), tweaks = Tweaks.List(),
                debloat = Debloat.List(), tools = Toolbox.List(), restorePoints = RestorePoint.Count(),
                sensors = t.Dump().ToList(),
            }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--hw-bench")   // mide la velocidad (6 s de procesador) y la guarda en el historial; no con un juego abierto
        {
            try { File.WriteAllText(args[1], JsonSerializer.Serialize(HwPanel.Run(), Json)); return 0; }
            catch (InvalidOperationException e) { File.WriteAllText(args[1], e.Message); return 2; }
        }
        if (args.Length >= 2 && args[0] == "--hw-dump")   // solo lectura: el panel «Equipo» tal como lo recibe la interfaz (sin medir velocidad)
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(HwPanel.Get(), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--tools-dump")   // solo lectura: las herramientas tal como las recibe la interfaz, con su logo
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Toolbox.List(), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--drivers-check")   // solo lectura: lo instalado y lo publicado por NVIDIA/AMD (no descarga nada)
        {
            var dl = Drivers.List();
            var dc = args.Length >= 3 && args[2] == "--red" ? Drivers.CheckAsync().GetAwaiter().GetResult() : null;
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { local = dl, check = dc }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 3 && args[0] == "--drivers-get")   // prueba (solo versión dev): busca, descarga y comprueba la firma de un driver; nunca abre el instalador
        {
            if (!Canal.Dev) return 2;   // la versión publicada solo descarga desde la interfaz, con el botón del usuario
            Drivers.CheckAsync().GetAwaiter().GetResult();
            var steps = new List<Drivers.Progress>();
            Drivers.DownloadAsync(args[1], pr => { if (pr.Stage != "download" || pr.Done == pr.Total) steps.Add(pr); }).GetAwaiter().GetResult();
            File.WriteAllText(args[2], JsonSerializer.Serialize(steps, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return steps.LastOrDefault()?.Stage == "ready" ? 0 : 1;
        }
        if (args.Length >= 3 && args[0] == "--drivers-install")   // prueba (solo versión dev): instala de verdad el driver ya descargado
        {
            // Esto toca el PC: pide el canal dev, el instalador ya descargado y comprobado, y permisos de administrador
            // (hacen falta para el punto de restauración). Es la misma ruta que usa la ventana, para probarla sin abrirla.
            if (!Canal.Dev) return 2;
            var diid = args[1];
            Drivers.CheckAsync().GetAwaiter().GetResult();
            var pasos = new List<Drivers.Progress>();
            void Anota(Drivers.Progress pr) { pasos.Add(pr); Console.Error.WriteLine($"{DateTime.Now:HH:mm:ss} {pr.Stage}: {pr.Message}"); }
            Drivers.DownloadAsync(diid, pr => { if (pr.Stage != "download") Anota(pr); }).GetAwaiter().GetResult();
            if (pasos.LastOrDefault()?.Stage != "ready") { File.WriteAllText(args[2], JsonSerializer.Serialize(pasos, new JsonSerializerOptions(Json) { WriteIndented = true })); return 1; }
            var rp = Drivers.CreateRestorePoint(diid);
            Anota(new(diid, "restore", 0, 0, rp.Ok, rp.Message));
            if (!rp.Ok) { File.WriteAllText(args[2], JsonSerializer.Serialize(pasos, new JsonSerializerOptions(Json) { WriteIndented = true })); return 1; }
            var antes = Drivers.List().Items.FirstOrDefault(i => i.Id == diid)?.Installed;
            System.Diagnostics.Process? diProc = null;
            Anota(Drivers.Launch(diid, out diProc, args.Length >= 4 ? args[3] : null));
            if (diProc is not null) Anota(Drivers.AfterLaunchAsync(diid, antes, diProc, Anota).GetAwaiter().GetResult());
            File.WriteAllText(args[2], JsonSerializer.Serialize(new { antes, pasos }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return pasos.LastOrDefault()?.Ok == true ? 0 : 1;
        }
        if (args.Length >= 3 && args[0] == "--drivers-verify")   // solo lectura: firma y firmante de un instalador ya descargado
        {
            using var vfs = new FileStream(args[1], FileMode.Open, FileAccess.Read, FileShare.Read);
            var why = Drivers.Verify(vfs, Path.GetFullPath(args[1]), args[2]);
            File.WriteAllText(args.Length >= 4 ? args[3] : args[1] + ".firma.txt", $"trust=0x{Drivers.Trust(Path.GetFullPath(args[1]), vfs.SafeFileHandle):X8} org={Drivers.SignerOrg(args[1])} ok={why is null} {why}");
            return why is null ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--apps-scan")   // solo lectura: inventario de apps clasificado (no quita nada)
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Debloat.View(force: true), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--apps-raw")   // solo lectura: lo que da el gestor de paquetes de Windows, sin clasificar
        {
            File.WriteAllText(args[1], WindowsAppHost.ScanRaw(CancellationToken.None).ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--leftovers-scan")   // solo lectura: qué restos vería Vigia de cada programa instalado (no quita nada)
        {
            var all = Win32Reader.Read();
            var res = all.Select(w => Leftovers.Scan(w, all, "after"))
                .Select(s => new { s.Program, s.Key, items = s.Items }).Where(s => s.items.Count > 0).ToList();
            File.WriteAllText(args[1], JsonSerializer.Serialize(res, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Claves separadas por |; una clave que acaba en ! pide además quitar el aprovisionamiento (solo modo Avanzado).
        static PlanRequest AppsReq(string keys, string mode) => new(mode, keys.Split('|', StringSplitOptions.RemoveEmptyEntries)
            .Select(k => k.EndsWith('!') ? (k[..^1], true) : (k, false)).ToList());
        if (args.Length >= 3 && args[0] == "--apps-plan")   // solo lectura: Vigia --apps-plan <claves separadas por |> <salida.json> [safe|custom|advanced]
        {
            var mode = args.Length >= 4 ? args[3] : "safe";
            var plan = Debloat.Preview(AppsReq(args[1], mode));
            File.WriteAllText(args[2], JsonSerializer.Serialize(plan, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--apps-history")   // solo lectura: historial de Apps con la recuperación que hay hoy
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Debloat.History(Debloat.Inventory(force: true)), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Lo mismo que el «Sí» de la vista Apps, por consola, para probar en la VM: Vigia --apps-run <claves> <huella del plan> <salida.json> [modo]
        // La huella sale de --apps-plan: si el equipo cambió entre medias no se quita nada (igual que en la interfaz).
        if (args.Length >= 4 && args[0] is "--apps-run" or "--apps-restore")
        {
            if (!LabGuard.Allowed) { Console.Error.WriteLine(LabGuard.Refusal); return 3; }
            var jo = new JsonSerializerOptions(Json) { WriteIndented = true };
            if (args[0] == "--apps-restore")   // Vigia --apps-restore <id del historial> - <salida.json>
            {
                var (ok, msg) = Debloat.Restore(args[1]);
                File.WriteAllText(args[3], JsonSerializer.Serialize(new { ok, msg }, jo));
                return ok ? 0 : 1;
            }
            var res = Debloat.Run(AppsReq(args[1], args.Length >= 5 ? args[4] : "safe"), args[2], null);
            File.WriteAllText(args[3], JsonSerializer.Serialize(res, jo));
            return res.Changed ? 5 : res.Failed > 0 || res.Stopped ? 1 : 0;
        }
        if (args.Length >= 3 && args[0] == "--broker-hold")   // solo VM de pruebas: vida del ayudante con una tarea larga
        {
            if (!LabGuard.Allowed) { Console.Error.WriteLine(LabGuard.Refusal); return 3; }
            return int.TryParse(args[1], out var hs) && hs is >= 30 and <= 1200 ? LabBrokerHold.Run(hs, args[2]) : 2;
        }
        if (args.Length >= 4 && args[0] == "--tweaks-lab")   // solo VM de pruebas: Vigia --tweaks-lab <state|apply|revert> <ids separados por |> <salida.json>
        {
            if (args[1] is not ("state" or "apply" or "revert")) return 2;
            var ids = args[2].Split('|', StringSplitOptions.RemoveEmptyEntries).ToHashSet();
            if (args[1] != "state" && !LabGuard.Allowed) { Console.Error.WriteLine(LabGuard.Refusal); return 3; }
            var batch = args[1] switch { "apply" => Tweaks.Apply(ids, restorePoint: false), "revert" => Tweaks.Revert(ids), _ => null };
            var state = Tweaks.List().Where(t => ids.Contains(t.Id)).Select(t => new { t.Id, t.State, t.Blocked, t.Status, t.Note }).ToList();
            File.WriteAllText(args[3], JsonSerializer.Serialize(new { batch, state }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return batch is null || batch.Ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--suggest")   // solo lectura: sugerencias con lo medido ahora
        {
            using var t = new Telemetry();
            t.Read(); Thread.Sleep(1200);
            File.WriteAllText(args[1], JsonSerializer.Serialize(Suggestions.Run(t, measureNetwork: false), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--startup")   // solo lectura: lo que arranca con Windows
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { startup = Startup.List(), display = Display.Status() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // «Apagar todos los programas» por consola, solo en laboratorio (VIGIA_LAB=1): Vigia.exe --startup-offall <salida.json>
        if (args.Length >= 2 && args[0] == "--startup-offall" && LabGuard.Allowed)
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { done = Startup.OffAll(), after = Startup.List() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // «Abrir Vigia al iniciar Windows» por consola, solo en laboratorio: Vigia.exe --autostart <on|off|review> <salida.json>
        if (args.Length >= 3 && args[0] == "--autostart" && LabGuard.Allowed)
        {
            object res = args[1] switch
            {
                "on" or "off" => AutoStart.Set(args[1] == "on") is var (ok, m) ? new { ok, message = m, enabled = AutoStart.Enabled() } : null!,
                _ => AutoStart.Review(),
            };
            File.WriteAllText(args[2], JsonSerializer.Serialize(res, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Fortnite por consola (laboratorio y soporte): Vigia.exe --fortnite <read|unlock|profile|perf|dx12> <salida.json>
        if (args.Length >= 3 && args[0] == "--fortnite")
        {
            object res = args[1] switch
            {
                "read" => Games.Fortnite(),
                "unlock" => Games.ApplyFortnite(false, null),
                "profile" => Games.ApplyFortnite(true, null),
                "perf" or "dx12" => Games.ApplyFortnite(false, args[1]),
                _ => new Games.Done(false, "uso: read|unlock|profile|perf|dx12"),
            };
            File.WriteAllText(args[2], JsonSerializer.Serialize(res, Json));
            return res is Games.Done { Ok: false } ? 1 : 0;
        }
        // Latencia de drivers: Vigia.exe --latency-probe <30|60|120> <salida.json> [--guardar]  (necesita administrador)
        if (args.Length >= 3 && args[0] == "--latency-probe")
        {
            var lsecs = int.Parse(args[1]);
            try
            {
                var lr = args.Contains("--guardar") ? Latency.RunAsync(lsecs, "").GetAwaiter().GetResult() : Latency.Measure(lsecs, "", CancellationToken.None);
                File.WriteAllText(args[2], lr is null ? "{\"error\":\"" + (Latency.Current.Error ?? "sin resultado").Replace("\"", "'") + "\"}" : JsonSerializer.Serialize(lr, Json));
                return lr is null ? 1 : 0;
            }
            catch (Exception e) { File.WriteAllText(args[2], JsonSerializer.Serialize(new { error = e.Message }, Json)); return 1; }
        }
        // Prueba de la medición: Vigia.exe --fps-probe <segundos> <salida.txt> [pid]
        // sin pid: cuenta los Present de todos los procesos (qué dibuja ahora mismo en el PC); con pid: estadística completa
        if (args.Length >= 3 && args[0] == "--fps-probe")
        {
            var secs = int.Parse(args[1]);
            File.WriteAllText(args[2], args.Length >= 4
                ? JsonSerializer.Serialize(Fps.Measure(int.Parse(args[3]), "probe", "probe", secs, "", CancellationToken.None, requireForeground: false), Json)
                : Fps.Probe(secs));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--restore-point")   // laboratorio: crea un punto (y activa la protección si se pide)
        {
            var lines = new List<string> { $"off antes: {RestorePoint.ProtectionOff()}", $"puntos antes: {RestorePoint.Count()}" };
            if (args.Contains("--enable")) { var en = RestorePoint.EnableC(); lines.Add($"enable: {en.Ok} {en.Message}"); }
            var r = RestorePoint.Create("Vigia: prueba de laboratorio");
            lines.Add($"create: ok={r.Ok} off={r.Off} {r.Message}");
            lines.Add($"off después: {RestorePoint.ProtectionOff()}"); lines.Add($"puntos después: {RestorePoint.Count()}");
            File.WriteAllLines(args[1], lines);
            return r.Ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--original")   // crea (si falta) la copia del estado original y lista las copias
        {
            var ok = Backups.EnsureOriginal(withRestorePoint: args.Contains("--rp"));
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { ok, list = Backups.List() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--backups")   // solo lectura: lista de copias
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Backups.List(), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--backup-restore")   // prueba: Vigia --backup-restore <id>
        {
            var r = Backups.Restore(args[1]);
            Console.WriteLine($"{r.Ok} {r.Message} {string.Join("; ", r.Errors)}");
            return r.Ok ? 0 : 1;
        }
        // Deshace ya los ajustes retirados que Vigia puso antes: Vigia.exe --undo-retired salida.json
        if (args.Length >= 2 && args[0] == "--undo-retired")
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize((object?)Tweaks.UndoRetired() ?? new { nothing = true }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 3 && args[0] == "--net-game")   // solo mide: «DNS por juego» como lo vería la interfaz
        {
            File.WriteAllText(args[2], JsonSerializer.Serialize(NetGame.Run(args[1]), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--games-list")   // solo lectura: «Tus juegos» como lo vería la interfaz
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(GameLibrary.WithIcons(GameLibrary.List()), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--simple-plan")   // solo lectura: qué haría el modo simple con las respuestas por defecto
        {
            var ans = args.Length >= 3 ? JsonSerializer.Deserialize<Simple.Answers>(File.ReadAllText(args[2]), Json)! : new Simple.Answers();
            File.WriteAllText(args[1], JsonSerializer.Serialize(Simple.Build(ans), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--geo-probe")   // diagnóstico: la interfaz no puede obtener la ubicación
        {
            ApplicationConfiguration.Initialize();
            return LocationGuard.Probe(args[1]);
        }
        if (args.Length >= 2 && args[0] == "--wifi-check")   // diagnóstico: lectura de Wi-Fi sin ubicación, sin datos de red
            return LocationGuard.WifiCheck(args[1]);
        if (args.Length >= 2 && args[0] == "--msdl-probe" && LabGuard.Allowed)
        {
            ApplicationConfiguration.Initialize();
            return IsoDownloadProbe.Run(args[1]);
        }
        // «Tus juegos» por consola, solo en la VM de pruebas: el mismo camino que el botón (busca por id, copia antes, solo HKCU).
        // Vigia --game-set <id> <gpu|fso> <on|off> <salida.json>
        if (args.Length >= 5 && args[0] == "--game-set")
        {
            if (!LabGuard.Allowed) { Console.Error.WriteLine(LabGuard.Refusal); return 3; }
            if (args[2] is not ("gpu" or "fso") || args[3] is not ("on" or "off")) return 2;
            var gr = GameLibrary.Set(args[1], args[2], args[3] == "on");
            var gg = GameLibrary.List().Games.FirstOrDefault(x => x.Id == args[1]);
            File.WriteAllText(args[4], JsonSerializer.Serialize(new { gr, game = gg }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return gr.Ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--simple-run" && LabGuard.Allowed)   // solo en la VM de pruebas
        {
            var tr = args[1] + ".trace.txt";
            void T(string m) { try { File.AppendAllText(tr, $"{DateTime.Now:HH:mm:ss.fff} {m}\r\n"); } catch { } }
            T("inicio");
            T("tweaks " + Tweaks.SnapshotAll().Count());
            T("startup " + Startup.SnapshotAll().Count());
            T("display " + Display.Status().Current?.Hz);
            T("debloat " + Debloat.List().Count);
            var ans = args.Length >= 3 ? JsonSerializer.Deserialize<Simple.Answers>(File.ReadAllText(args[2]), Json)! : new Simple.Answers();
            T("respuestas leídas");
            var steps = new List<Simple.Step>();
            var plan = Simple.Build(ans); T("plan " + plan.Stages.Count);
            var rep = Simple.Run(plan, st => { lock (steps) steps.Add(st); T($"etapa {st.Index} {st.Id} {st.State} {st.Detail}"); }, _ => { });
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { rep, steps }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return rep.Ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--drift")   // solo lectura: Vigia --drift <salida.json> [segundos]
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Drift.Run(args.Length >= 3 ? int.Parse(args[2]) : 10), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--sensor-read")   // diagnóstico: lo que llega del servicio de sensores, tal cual
        {
            var (st, cpu, data) = SensorHost.ReadShared();
            // Los dos mapas por separado: con Vigia y Vigia Dev instaladas uno de los servicios publica a cero y
            // los datos salen del otro canal. Decir «map: el mío» cuando vienen del vecino sería mentir.
            var ahora = DateTime.UtcNow;
            var (stMio, cpuMio, _) = SensorHost.ReadShared(SensorHost.MapName, ahora);
            var (stOtro, cpuOtro, _) = SensorHost.ReadShared(SensorHost.AltMapName, ahora);
            File.WriteAllText(args[1], JsonSerializer.Serialize(new
            {
                state = st.ToString(), cpu,
                esteCanal = new { map = SensorHost.MapName, state = stMio.ToString(), cpu = cpuMio },
                otroCanal = new { map = SensorHost.AltMapName, state = stOtro.ToString(), cpu = cpuOtro },
                mem = data?.Mem, sto = data?.Sto,
            }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--disk-direct")   // solo lectura: lo que cada disco contesta a Windows sin servicio ni permisos
        {
            var rows = new List<object>();
            foreach (var (num, model, bus) in Health.Numbered())
                rows.Add(new { number = num, model, bus, reading = DiskDirect.Read(num, bus) });
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { elevated = Telemetry.Elevated, protectedFolders = DiskGuard.Protected(), disks = rows },
                new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--health")   // solo lectura: lo que muestra «Salud de discos» (sin analizar ni optimizar)
        {
            using var t = new Telemetry();
            t.Read(); Thread.Sleep(1200); t.Read();
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { elevated = Telemetry.Elevated, service = SensorHost.Enabled, health = Health.Scan(t) },
                new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--opt-status")   // solo lectura: lo que muestra «Optimizar unidades» (no analiza ni optimiza)
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Optimize.Status(false), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 3 && args[0] == "--optimize")   // prueba: Vigia --optimize <D:> <salida.json> [analyze|cancel]
        {
            var mode = args.Length >= 4 ? args[3] : "";
            var lines = new List<string>();
            if (mode == "recancel") { var t0 = Optimize.RunAsync(args[1], _ => { }); Thread.Sleep(1500); Optimize.Cancel(); t0.GetAwaiter().GetResult(); }
            var task = Optimize.RunAsync(args[1], p => { lock (lines) lines.Add(p.Line); });
            int? frag = null;
            if (mode == "analyze") { Thread.Sleep(1500); frag = Optimize.Status(true).Volumes.First(v => v.Letter == args[1]).Fragmented; }
            if (mode == "cancel") { Thread.Sleep(1500); Optimize.Cancel(); }
            var r = task.GetAwaiter().GetResult();
            var after = Optimize.Status(r.Ok, args[1]).Volumes.First(v => v.Letter == args[1]);
            File.WriteAllText(args[2], JsonSerializer.Serialize(new { r, frag, busyAfter = Optimize.Busy, after, lines = lines.Where(l => !l.Contains('%')).TakeLast(15).ToList() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--timer-hold")   // prueba: Vigia --timer-hold <salida.json> [segundos]; pide 0,5 ms, mide y suelta
        {
            var secs = args.Length >= 3 && int.TryParse(args[2], out var ts) ? Math.Clamp(ts, 1, 120) : 10;
            var before = TimerRes.Status();
            TimerRes.Sync(true);
            var during = TimerRes.Status();
            Thread.Sleep(secs * 1000);
            TimerRes.Sync(false);
            Thread.Sleep(300);
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { before, during, after = TimerRes.Status() }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--rates")   // solo lectura: Vigia --rates <salida.json> [segundos]
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(Drift.Rates(args.Length >= 3 ? int.Parse(args[2]) : 5), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--diag")   // solo lectura: lo mismo que «Analizar» en Diagnóstico. Vigia --diag <salida.json>
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { diag = Diagnostics.Run(7), sec = Security.Status(), pos = Security.Posture() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--crashes")   // solo lectura: Vigia --crashes <salida.json> [días]
        {
            var days = args.Length >= 3 ? int.Parse(args[2]) : 7;
            File.WriteAllText(args[1], JsonSerializer.Serialize(Diagnostics.Crashes(days), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--procs")   // solo lectura: Vigia --procs <salida.json> [segundos]
        {
            Procs.Reset(); Procs.Sample();
            var secs = args.Length >= 3 ? int.Parse(args[2]) : 3;
            Procs.View? v = null;
            for (int i = 0; i < secs; i++) { Thread.Sleep(1000); v = Procs.Sample(); }
            File.WriteAllText(args[1], JsonSerializer.Serialize(v, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--startup-remove")   // prueba: Vigia --startup-remove <id>
        {
            var q = Startup.Remove(args[1]);
            Console.WriteLine($"{q.Ok} {q.Message}");
            return q.Ok ? 0 : 1;
        }
        if (args.Length >= 3 && args[0] == "--startup-set")   // prueba: Vigia --startup-set <id> on|off
        {
            var r = Startup.Set(args[1], args[2] == "on");
            Console.WriteLine($"{r.Ok} {r.Message}");
            return r.Ok ? 0 : 1;
        }
        if (args.Length >= 3 && args[0] == "--display-test")   // prueba sin cambiar nada: ¿acepta Windows ese modo estirado?
        {
            var ok = Display.Test(int.Parse(args[1]), int.Parse(args[2]));
            File.WriteAllText(args[3], ok);
            return ok.StartsWith("OK") ? 0 : 1;
        }
        // Pruebas de laboratorio (VM): Vigia --lab <apply|revert|debloat|list> <ids|all> <salida.json>
        if (args.Length >= 4 && args[0] == "--lab")
        {
            object res;
            IEnumerable<string> Ids(IEnumerable<string> all) => args[2] == "all" ? all : args[2].Split(',');
            if (args[1] is "apply" or "revert" or "debloat" or "clean" or "docache" && !LabGuard.Allowed) { Console.Error.WriteLine(LabGuard.Refusal); return 3; }
            switch (args[1])
            {
                case "apply": res = Tweaks.Apply(Ids(Tweaks.List().Select(t => t.Id)).ToList(), restorePoint: false); break;
                case "revert": res = Tweaks.Revert(Ids(Tweaks.List().Select(t => t.Id)).ToList()); break;
                case "debloat": res = Debloat.Remove(Ids(Debloat.List().Where(a => a.Installed).Select(a => a.Id)).ToList()); break;
                case "clean": res = Cleanup.Run(args[2].Split(',')); break;   // lo mismo que «Limpiar» de la interfaz (solo VM)
                case "cleanscan": res = Cleanup.Scan(); break;                 // solo lectura
                case "docache":   // el limpiador de Optimización de distribución a pelo, con su motivo (args[2]: scan|purge; solo VM)
                    var (dok, dused, derr) = DoCacheCleaner.Run(args[2] == "purge", TimeSpan.FromMinutes(5));
                    res = new { ok = dok, used = dused, error = derr }; break;
                default: res = new { tweaks = Tweaks.List(), apps = Debloat.List(), lab = Tweaks.Lab }; break;
            }
            File.WriteAllText(args[3], JsonSerializer.Serialize(res, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Laboratorio del antivirus: Vigia.exe --sec <status|enable|scan> <salida.json>
        // ISO limpia desde la línea de órdenes (laboratorio): --iso inspect <iso> <salida.json> | --iso build <opciones.json> <salida.json>
        // USB (laboratorio): --usb list <salida.json> | --usb write <iso> <disco> <serie> <salida.json> [legacy]  (write BORRA la memoria)
        if (args.Length >= 3 && args[0] == "--usb")
        {
            var jo = new JsonSerializerOptions(Json) { WriteIndented = true };
            if (args[1] == "list") { File.WriteAllText(args[2], JsonSerializer.Serialize(IsoBuild.UsbList(), jo)); return 0; }
            if (args[1] == "write" && args.Length >= 6)
            {
                var plog = args[5] + ".log"; string last = "";
                var res = IsoBuild.ToUsb(args[2], int.Parse(args[3]), args[4], args.Length > 6 && args[6] == "legacy", pr =>
                {
                    var line = $"{pr.Num}/{pr.Of} {pr.Step} {(pr.Pct is { } v ? $"{v:0}%" : "")}";
                    if (line != last) { last = line; File.AppendAllText(plog, $"{DateTime.Now:HH:mm:ss} {line}{Environment.NewLine}"); }
                });
                File.WriteAllText(args[5], JsonSerializer.Serialize(res, jo));
                return res.Ok ? 0 : 1;
            }
            return 2;
        }
        if (args.Length >= 4 && args[0] == "--iso")
        {
            var jo = new JsonSerializerOptions(Json) { WriteIndented = true };
            if (args[1] == "inspect") { File.WriteAllText(args[3], JsonSerializer.Serialize(IsoBuild.Inspect(args[2]), jo)); return 0; }
            var opt = JsonSerializer.Deserialize<IsoBuild.Options>(File.ReadAllText(args[2]), Json)!;
            if (Environment.GetEnvironmentVariable("VIGIA_ISO_LAB_XML") is { Length: > 0 } lab) IsoBuild.LabUnattend = File.ReadAllText(lab);
            var plog = args[3] + ".log"; string last = "";
            var res = IsoBuild.Build(opt, pr =>
            {
                var line = $"{pr.Num}/{pr.Of} {pr.Step} {(pr.Pct is { } v ? $"{v:0}%" : "")}";
                if (line != last) { last = line; File.AppendAllText(plog, $"{DateTime.Now:HH:mm:ss} {line}{Environment.NewLine}"); }
            });
            File.WriteAllText(args[3], JsonSerializer.Serialize(res, jo));
            return res.Ok ? 0 : 1;
        }
        // Vigia --wallpaper <status|set|restore> <salida.json>  (set/restore solo en laboratorio: cambian el fondo)
        if (args.Length >= 3 && args[0] == "--wallpaper")
        {
            object wres = args[1] switch
            {
                "set" when Environment.GetEnvironmentVariable("VIGIA_LAB") == "1" => Wallpaper.Apply(),
                "restore" when Environment.GetEnvironmentVariable("VIGIA_LAB") == "1" && Wallpaper.Status().BackupId is { } wb => Backups.Restore(wb),
                _ => Wallpaper.Status(),
            };
            File.WriteAllText(args[2], JsonSerializer.Serialize(new { result = wres, after = Wallpaper.Status() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length == 2 && args[0] == "--bios-leer")
        {
            var setup = BiosSetup.Live.Get();
            using var output = new FileStream(args[1], FileMode.CreateNew, FileAccess.Write);
            JsonSerializer.Serialize(output, setup, new JsonSerializerOptions(Json) { WriteIndented = true });
            return setup.Available ? 0 : 2;
        }
        if (args.Length >= 2 && args[0] == "--bios-max") { File.WriteAllText(args[1], JsonSerializer.Serialize(Bios.GetWithSetup(), new JsonSerializerOptions(Json) { WriteIndented = true })); return 0; }
        if (args.Length >= 2 && args[0] == "--bios") { File.WriteAllText(args[1], JsonSerializer.Serialize(Bios.Get(), new JsonSerializerOptions(Json) { WriteIndented = true })); return 0; }
        if (args.Length >= 3 && args[0] == "--sec")
        {
            var log = new List<string>();
            object res = args[1] switch
            {
                "enable" => Security.Enable(log.Add),
                "scan" => Security.UpdateAndScan(log.Add),
                _ => Security.Status(),
            };
            File.WriteAllText(args[2], JsonSerializer.Serialize(new { result = res, progress = log, after = Security.Status() },
                new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Ajustes 3D globales del driver de NVIDIA, solo lectura: Vigia.exe --nv-read <salida.json>
        if (args.Length >= 2 && args[0] == "--nv-check")
        {
            File.WriteAllText(args[1], NvDrs.LiveCheck(args.Length >= 3 && args[2] == "--ida-y-vuelta"));
            return 0;
        }
        // Planes de energía: lectura y poner otra vez el que ya se usa (no cambia nada): Vigia.exe --plans <salida.txt>
        if (args.Length >= 2 && args[0] == "--plans")
        {
            File.WriteAllText(args[1], PowerPlans.LiveCheck());
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--nv-read")
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(NvDrs.Probe(), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Lectura de «Tu PC para jugar» y del antivirus, sin cambiar nada: Vigia.exe --rig <salida.json>
        if (args.Length >= 2 && args[0] == "--rig")
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { screens = Rig.Screens(), checks = Rig.Checks(), security = Security.Status() },
                new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Velocidad (baja y sube datos de relleno a Cloudflare; no cambia nada): Vigia.exe --speed <salida.json>
        if (args.Length >= 2 && args[0] == "--speed")
        {
            File.WriteAllText(args[1], JsonSerializer.Serialize(NetSpeed.Run().GetAwaiter().GetResult(), new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        // Red, solo lectura (mide; no cambia DNS ni ajustes): Vigia.exe --net <salida.json> [--dns]
        // Curve Optimizer en vivo (solo versión dev, como administrador). read = solo lee; test <min> = mide, pone −10 y lo prueba
        // (si falla lo quita); off = lo quita; boot = lo que hace el servicio al arrancar. El progreso va a <salida>.txt.
        if (args.Length >= 3 && args[0] == "--cpu-curve")
        {
            if (!Canal.Dev) return 2;
            if (!Elevation.IsAdmin || InstallTrust.Problem(AppContext.BaseDirectory) is not null) return 3;
            var outp = args[1]; var prog = outp + ".txt";
            void P(string line) { try { File.AppendAllText(prog, $"{DateTime.Now:HH:mm:ss} {line}{Environment.NewLine}"); } catch { } }
            object res;
            var rc = 0;
            switch (args[2])
            {
                case "read": res = CpuCurve.Read(); break;
                case "off": { var (ok, msg) = CpuCurve.Off(); res = new { ok, msg, state = CpuCurve.Load() }; rc = ok ? 0 : 1; break; }
                case "boot": res = new { did = CpuCurve.AtBoot(), state = CpuCurve.Load() }; break;
                case "test":
                {
                    var min = args.Length > 3 && double.TryParse(args[3], System.Globalization.CultureInfo.InvariantCulture, out var m) ? Math.Clamp(m, 1, 60) : 15;
                    P($"inicio: {min} min");
                    var r = CpuCurve.Test(min, P, CancellationToken.None, out var why);
                    res = new { why, result = r, state = CpuCurve.Load(), now = CpuCurve.Read() };
                    rc = r is { Passed: true } ? 0 : 1;
                    P($"fin rc={rc} {why}");
                    break;
                }
                default: return 2;
            }
            File.WriteAllText(outp, JsonSerializer.Serialize(res, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return rc;
        }
        if (args.Length >= 2 && args[0] == "--dns-clean")   // prueba (solo versión dev, como administrador): «Quitar DNS» o, con «undo», «Volver al DNS de antes»
        {
            if (!Canal.Dev) return 2;   // la versión publicada solo lo hace con el botón del usuario
            var before = Net.ManualAll();
            var done = args.Length > 2 && args[2] == "undo" ? Net.UndoDns() : Net.ClearDns();
            File.WriteAllText(args[1], JsonSerializer.Serialize(new { before, done, after = Net.ManualAll() }, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return done.Ok ? 0 : 1;
        }
        if (args.Length >= 2 && args[0] == "--net")
        {
            object o = args.Contains("--dns") ? new { info = Net.Read(), measure = Net.RunMeasure(40), dns = Net.RunDns() } : new { info = Net.Read(), measure = Net.RunMeasure(40) };
            File.WriteAllText(args[1], JsonSerializer.Serialize(o, new JsonSerializerOptions(Json) { WriteIndented = true }));
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--selftest")
        {
            // Las pruebas nunca usan la clave real de %ProgramData%\Vigia\claves (ni la crean): si el PC tiene UAC apagado
            // el selftest corre como administrador y, sin esto, dejaría una clave de verdad en el sistema.
            var testKeys = Path.Combine(Path.GetTempPath(), "vigia-selftest-claves-" + Guid.NewGuid().ToString("N")[..8]);
            BackupGuard.KeyDirOverride = testKeys;
            var report = Cleanup.SelfTest() + Environment.NewLine + "--- ajustes" + Environment.NewLine + Tweaks.SelfTest()
                + Environment.NewLine + "--- catálogo" + Environment.NewLine + Tweaks.CatalogSelfTest()
                + Environment.NewLine + "--- mensajes de la interfaz" + Environment.NewLine + UiMessage.SelfTest()
                + Environment.NewLine + "--- PawnIO (sin instalar nada)" + Environment.NewLine + Pawn.SelfTest()
                + Environment.NewLine + "--- sugerencias" + Environment.NewLine + Suggestions.SelfTest()
                + Environment.NewLine + "--- reporte para soporte" + Environment.NewLine + SupportReport.SelfTest()
                + Environment.NewLine + "--- datos de uso (sin red)" + Environment.NewLine + Reportes.SelfTest()
                + Environment.NewLine + "--- pantalla (resolución y Hz)" + Environment.NewLine + Display.SelfTest()
                + Environment.NewLine + "--- juegos" + Environment.NewLine + Games.SelfTest()
                + Environment.NewLine + "--- tus juegos" + Environment.NewLine + GameLibrary.SelfTest()
                + Environment.NewLine + "--- fps" + Environment.NewLine + Fps.SelfTest()
                + Environment.NewLine + "--- latencia" + Environment.NewLine + Latency.SelfTest()
                + Environment.NewLine + "--- ratón (Hz)" + Environment.NewLine + Drift.SelfTest()
                + Environment.NewLine + "--- procesos" + Environment.NewLine + Procs.SelfTest()
                + Environment.NewLine + "--- red" + Environment.NewLine + Net.SelfTest()
                + Environment.NewLine + "--- último uso de apps (solo lectura)" + Environment.NewLine + AppUsage.SelfTest()
                + Environment.NewLine + "--- restos al desinstalar" + Environment.NewLine + Leftovers.SelfTest()
                + Environment.NewLine + "--- velocidad" + Environment.NewLine + NetSpeed.SelfTest()
                + Environment.NewLine + "--- dns por juego" + Environment.NewLine + NetGame.SelfTest()
                + Environment.NewLine + "--- ajustes del driver de NVIDIA" + Environment.NewLine + NvDrs.SelfTest()
                + Environment.NewLine + "--- planes de energía" + Environment.NewLine + PowerPlans.SelfTest()
                + Environment.NewLine + "--- puntero del ratón" + Environment.NewLine + MousePointer.SelfTest()
                + Environment.NewLine + "--- bios y drivers (solo lectura)" + Environment.NewLine + Bios.SelfTest()
                + Environment.NewLine + "--- BIOS escritura (firmware simulado)" + Environment.NewLine + BiosSetup.SelfTest()
                + Environment.NewLine + "--- equipo" + Environment.NewLine + Rig.SelfTest() + Environment.NewLine + Rig.ReBarSelfTest() + Environment.NewLine + Rig.SlotSelfTest()
                + Environment.NewLine + "--- herramientas" + Environment.NewLine + Toolbox.SelfTest()
                + Environment.NewLine + "--- antitrampas" + Environment.NewLine + AntiCheat.SelfTest()
                + Environment.NewLine + "--- memoria" + Environment.NewLine + Memory.SelfTest()
                + Environment.NewLine + "--- reloj de Windows (0,5 ms)" + Environment.NewLine + TimerRes.SelfTest()
                + Environment.NewLine + "--- discos" + Environment.NewLine + Optimize.SelfTest()
                + Environment.NewLine + "--- discos sin servicio (salud que da Windows)" + Environment.NewLine + DiskDirect.SelfTest()
                + Environment.NewLine + "--- seguridad de Windows (solo lectura)" + Environment.NewLine + Security.SelfTest()
                + Environment.NewLine + "--- versiones" + Environment.NewLine + Updates.SelfTest()
                + Environment.NewLine + "--- apps de Windows (gestor de paquetes de Windows, sin PowerShell)" + Environment.NewLine + Debloat.SelfTest()
                + Environment.NewLine + "--- ISO (cuentas)" + Environment.NewLine + IsoBuild.SelfTest()
                + Environment.NewLine + "--- USB de instalación (sin PowerShell)" + Environment.NewLine + IsoBuild.UsbSelfTest()
                + Environment.NewLine + "--- arranque (bcdedit en cualquier idioma)" + Environment.NewLine + Diagnostics.BcdSelfTest()
                + Environment.NewLine + "--- Hyper-V (quién lo usa y la opción de arranque)" + Environment.NewLine + Hyperv.SelfTest()
                + Environment.NewLine + "--- servicios que importan" + Environment.NewLine + Diagnostics.SvcSelfTest()
                + Environment.NewLine + "--- permisos (carpeta protegida)" + Environment.NewLine + InstallTrust.SelfTest()
                + Environment.NewLine + "--- permisos (operaciones de administrador)" + Environment.NewLine + AdminOps.SelfTest()
                + Environment.NewLine + "--- enlaces externos" + Environment.NewLine + Support.SelfTest()
                + Environment.NewLine + "--- inicio con Windows" + Environment.NewLine + AutoStart.SelfTest()
                + Environment.NewLine + "--- apps de la Store que arrancan con Windows" + Environment.NewLine + Startup.SelfTest()
                + Environment.NewLine + "--- copias (restauración)" + Environment.NewLine + BackupGuard.SelfTest()
                + Environment.NewLine + "--- comandos de laboratorio (solo en VM)" + Environment.NewLine + LabGuard.SelfTest()
                + Environment.NewLine + "--- sensores de Vigia (servicio de solo lectura)" + Environment.NewLine + SensorHost.SelfTest()
                + Environment.NewLine + "--- Curve Optimizer en vivo (sin tocar el procesador)" + Environment.NewLine + CurveSelfTest()
                + Environment.NewLine + "--- canal (pública o dev)" + Environment.NewLine + Canal.SelfTest()
                + Environment.NewLine + "--- drivers (NVIDIA y AMD, sin red)" + Environment.NewLine + Drivers.SelfTest()
                + Environment.NewLine + "--- esperar al instalador entero" + Environment.NewLine + InstallerWait.SelfTest()
                + Environment.NewLine + "--- BIOS: comparación con la última vez (solo lectura)" + Environment.NewLine + BiosWatch.SelfTest()
                + Environment.NewLine + "--- equipo (procesador, placa, memoria, SPD, gráfica, prueba de velocidad)" + Environment.NewLine + HwPanel.SelfTest();
            try { Directory.Delete(testKeys, true); } catch { }
            BackupGuard.KeyDirOverride = null;
            File.WriteAllText(args[1], report);
            return report.Contains("FAIL") ? 1 : 0;
        }
        // Prueba de la descarga de Puente: Vigia.exe --puente-get <carpeta> -> baja Puente ahí y comprueba la firma
        if (args.Length >= 2 && args[0] == "--puente-get")
        {
            var err = Updates.EnsurePuenteAsync(Path.Combine(args[1], "Puente.exe")).GetAwaiter().GetResult();
            Console.WriteLine(err ?? "ok");
            return err is null ? 0 : 1;
        }
        // «Datos de uso»: lo que saldría del PC ahora mismo, sin enviar nada. Vigia.exe --reportes salida.json
        if (args.Length >= 2 && args[0] == "--reportes")
        {
            var c = Settings.Load();
            File.WriteAllText(args[1], Reportes.Vista(c));
            Console.WriteLine($"datos de uso: {(Reportes.On(c) ? "encendido" : "apagado")} · canal {Canal.Id} · destino {Reportes.Api}");
            return 0;
        }
        // Prueba de envío de los datos de uso, solo desde la consola y solo con una carpeta de datos aparte
        // (VIGIA_DATA): manda una fila marcada como prueba y dice qué contestó el servidor. Vigia.exe --reportes-prueba
        if (args.Length >= 1 && args[0] == "--reportes-prueba")
        {
            Console.WriteLine(Reportes.PruebaEnvioAsync().GetAwaiter().GetResult());
            return 0;
        }
        // Menú de la bandeja en cada idioma, sin mostrar nada: Vigia.exe --tray-dump salida.txt
        if (args.Length >= 2 && args[0] == "--tray-dump")
        {
            ApplicationConfiguration.Initialize();
            using var f = new MainForm();
            File.WriteAllText(args[1], MainForm.Dump(f));
            return 0;
        }
        // Una orden de consola que llegó hasta aquí vino incompleta o no está permitida en este equipo (las de laboratorio
        // exigen la VM): se rechaza sin abrir la interfaz ni tocar nada, en vez de arrancar Vigia como si se hubiera hecho doble clic.
        if (args.Length >= 1 && ConsoleVerbs.Contains(args[0]))
        {
            Console.Error.WriteLine($"{args[0]}: faltan datos o es solo para la máquina virtual de pruebas. No se cambió nada.");
            return 2;
        }
        // Una sola ventana: si ya está abierta, no abrir otra
        using var mutex = new Mutex(true, @"Local\" + Canal.Carpeta + ".SingleInstance", out var first);
        if (!first)
        {
            // ya está abierta (quizá escondida en la bandeja): pedirle que se muestre.
            // Si esta segunda copia viene del arranque con Windows (--tray), no: sacaría de un juego a pantalla completa.
            if (args.Length >= 1 && args[0] == AutoStart.Arg) return 0;
            try { using var ev = EventWaitHandle.OpenExisting(MainForm.ShowEventName); ev.Set(); } catch { }
            return 0;
        }
        ApplicationConfiguration.Initialize();
        // «Datos de uso»: si Vigia se cierra por un fallo, queda apuntado (tapado) para el próximo arranque.
        // Hasta ahora no se apuntaba en ningún sitio: el cierre por la librería de NVIDIA no dejó rastro.
        // lo elegido en el instalador («No mandar datos») se aplica antes de contar nada
        if (!Elevation.InBroker && (args.Length == 0 || args[0] == AutoStart.Arg)) Reportes.LeeInstalador();
        Reportes.Enabled = Reportes.On(Settings.Load());
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Reportes.Error("cierre", e.ExceptionObject as Exception);
        TaskScheduler.UnobservedTaskException += (_, e) => { Reportes.Error("tarea", e.Exception); e.SetObserved(); };
        Application.ThreadException += (_, e) => Reportes.Error("ventana", e.Exception);
        if (args.Length == 0 || args[0] == AutoStart.Arg) { IconOnce(); _ = Task.Run(Wallpaper.Refresh); }
        // Migración síncrona antes del valor de fábrica: conservar el opt-out y evitar carreras con Configuración.
        // Las herramientas de consola, capturas y canal dev nunca registran tareas.
        if ((args.Length == 0 || args[0] == AutoStart.Arg) && !Canal.Dev && Updates.Installed && Elevation.IsAdmin)
        {
            var migration = AutoStart.Repair();
            if (migration.Ok && AutoStart.DefaultNeeded(Settings.Load().AutoStartDefaultDone, Updates.Installed, Canal.Dev))
                try { AutoStart.ApplyDefault(Settings.Load()); } catch { }
        }
        // Verificación visual: Vigia.exe --snap salida.png [storage] -> captura la UI real tras ~8 s y sale
        // Consumo real: Vigia.exe --bench salida.json -> 30 s abierta, 60 s minimizada, y sale
        Application.Run(args.Length >= 2 && args[0] == "--snap" ? new MainForm(args[1], args.ElementAtOrDefault(2))
            : args.Length >= 2 && args[0] == "--bench" ? new MainForm(null, null, args[1])
            : args.Length >= 2 && args[0] == "--restore-test" ? new MainForm(null, null, null, args[1])
            : args.Length >= 1 && args[0] == AutoStart.Arg ? new MainForm(startHidden: true) : new MainForm());
        return 0;
    }
    // Tras instalar o actualizar, Windows puede seguir mostrando el icono viejo en el acceso directo
    // (lo guarda en caché). Una vez por versión se le avisa que lo vuelva a leer; no abre nada.
    [System.Runtime.InteropServices.DllImport("shell32.dll")] static extern void SHChangeNotify(int ev, uint flags, IntPtr a, IntPtr b);
    static void IconOnce()
    {
        try
        {
            var v = typeof(Program).Assembly.GetName().Version?.ToString() ?? "";
            var mark = Path.Combine(Settings.Dir, "icono.txt");
            if (File.Exists(mark) && File.ReadAllText(mark) == v) return;
            SHChangeNotify(0x08000000, 0x2000, IntPtr.Zero, IntPtr.Zero);   // SHCNE_ASSOCCHANGED, SHCNF_FLUSHNOWAIT
            Directory.CreateDirectory(Settings.Dir);
            File.WriteAllText(mark, v);
        }
        catch { }
    }

}

sealed partial class MainForm : Form
{
    readonly WebView2 _web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(14, 10, 24) };
    readonly Lazy<Telemetry> _telemetry = new(() => new Telemetry());
    Telemetry _tel => _telemetry.Value;
    readonly System.Windows.Forms.Timer _timer = new() { Interval = 1000 };
    bool _busy;
    int _tick;
    Settings _cfg = Settings.Load();
    readonly string? _snapPath, _snapView, _benchPath, _restorePath;
    bool _resting;   // minimizada: sin sensores ni dibujo, solo el vistazo barato a la RAM para la liberación automática

    public MainForm(string? snapPath = null, string? snapView = null, string? benchPath = null, string? restorePath = null) : this()
    {
        _snapPath = snapPath; _snapView = snapView; _benchPath = benchPath; _restorePath = restorePath;
        // Las capturas no deben salir en tu escritorio (puedes estar jugando): ventana fuera de toda pantalla,
        // sin activarse y sin botón en la barra de tareas. WebView2 sigue dibujando (ver InitAsync).
        if (snapPath is not null || restorePath is not null)
        {
            StartPosition = FormStartPosition.Manual; ShowInTaskbar = false;
            var vs = SystemInformation.VirtualScreen;
            Location = new Point(vs.Right + 200, vs.Bottom + 200);
        }
    }

    // Al iniciar Windows (tarea oculta): directa a la bandeja, sin que la ventana llegue a verse ni salga en la barra de tareas.
    readonly bool _startHidden;
    public MainForm(bool startHidden) : this()
    {
        _startHidden = startHidden;
        // Nada de «minimizada»: Windows la activa al mostrarla y eso saca del juego que esté al frente.
        // Se crea invisible, fuera de la pantalla y sin activar; luego se esconde en la bandeja.
        if (startHidden) { StartPosition = FormStartPosition.Manual; Location = new Point(-32000, -32000); ShowInTaskbar = false; Opacity = 0; }
    }
    protected override bool ShowWithoutActivation => (_startHidden && Opacity == 0) || _snapPath is not null || _restorePath is not null;

    public MainForm()
    {
        Text = Canal.Nombre;
        Width = 1360; Height = 860; MinimumSize = new Size(1024, 680);
        BackColor = Color.FromArgb(14, 10, 24);
        StartPosition = FormStartPosition.CenterScreen;
        try { Icon = new Icon(Path.Combine(AppContext.BaseDirectory, "vigia.ico")); } catch { }
        Controls.Add(_web);
        Load += async (_, _) =>
        {
            if (_snapPath is null && _restorePath is null) InitTray();   /* --bench mide con el icono puesto */
            await InitAsync();
            if (IsDisposed) return;
            if (_snapPath is null && Updates.Installed) _ = UndoRetiredAsync();   // una copia de prueba no deshace ajustes del PC
            // La dependencia de sensores se prepara en Puente, nunca al abrir Monitor.
            if (_startHidden)
            {
                Hide(); ShowInTaskbar = true; Opacity = 1; CenterToScreen();
                await SetRestingAsync(true);
                _ = ReviewAfterLogonAsync();
            }
        };
        FormClosed += (_, _) => { _timer.Stop(); _timer.Dispose(); Optimize.Cancel(); Reportes.Cerrada(); if (_telemetry.IsValueCreated) _tel.Dispose(); };
        Resize += async (_, _) => await SetRestingAsync(WindowState == FormWindowState.Minimized);
        Activated += (_, _) => { if (!_resting) _timer.Interval = 1000; EnsureAwake(); };
        Deactivate += (_, _) => { if (!_resting) _timer.Interval = 2000; };   // detrás de otra ventana: la mitad de lecturas
    }

    async Task InitAsync()
    {
        // --snap usa su propio perfil: si Vigia ya está abierta, compartir la carpeta bloquea WebView2
        var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Canal.Carpeta, _snapPath is null ? "WebView2" : "WebView2-snap");
        // fuera de pantalla Chromium da la ventana por tapada y deja de dibujar: en capturas se le pide que no lo haga
        var opts = _snapPath is null ? null : new CoreWebView2EnvironmentOptions(
            "--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding");
        var env = await CoreWebView2Environment.CreateAsync(null, data, opts);
        await _web.EnsureCoreWebView2Async(env);
        var core = _web.CoreWebView2;
        var ui = Path.Combine(AppContext.BaseDirectory, "wwwroot");
        core.SetVirtualHostNameToFolderMapping("app.vigia", ui, CoreWebView2HostResourceAccessKind.DenyCors);
#if DEBUG
        core.Settings.AreDevToolsEnabled = System.Diagnostics.Debugger.IsAttached;
#else
        core.Settings.AreDevToolsEnabled = false;
#endif
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        // la interfaz no usa objetos nativos expuestos a JavaScript, ni atajos del navegador (F5, Ctrl+P…), ni autocompletar
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = System.Diagnostics.Debugger.IsAttached;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        // Solo se navega a la UI local
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(UiMessage.Origin, StringComparison.Ordinal)) e.Cancel = true; };
        core.FrameNavigationStarting += (_, e) => { if (!e.Uri.StartsWith(UiMessage.Origin, StringComparison.Ordinal)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        // si Windows cierra o cuelga el proceso que dibuja la página (poca memoria con la ventana minimizada, un fallo
        // de la gráfica), la ventana se quedaba en negro hasta cerrar Vigia: se vuelve a cargar la página.
        core.ProcessFailed += (_, e) =>
        {
            if (e.ProcessFailedKind is CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive
                && !IsDisposed)
                BeginInvoke(() => { try { _web.CoreWebView2?.Reload(); } catch { } });
        };
        core.DownloadStarting += (_, e) => { e.Cancel = true; e.Handled = true; };
        core.WebMessageReceived += OnMessage;
        // la interfaz no pide ubicación, cámara ni nada: si algo lo intentara, se deniega sin mostrar nada (LocationGuard)
        LocationGuard.Harden(core, "interfaz");
        // en capturas no sale la bienvenida (salvo que se pida con --snap … welcome / tour-N)
        if (_snapPath is not null) await core.AddScriptToExecuteOnDocumentCreatedAsync("window.__vigiaSnap = true;");
        // animación de entrada: siempre (no se puede apagar); al abrir la ventana a mano y cada vez que vuelve de minimizada o de la bandeja (SetRestingAsync)
        else if (_benchPath is null && !_startHidden) await core.AddScriptToExecuteOnDocumentCreatedAsync("window.__vigiaIntro = true;");
        // Abrir hardware y consultar WMI fuera del hilo de la ventana.
        await Task.Run(() => _telemetry.Value);
        if (IsDisposed) { _tel.Dispose(); return; }
        core.Navigate("https://app.vigia/index.html");
        _timer.Tick += async (_, _) => await PushAsync();
        _timer.Start();
        if (_snapPath is not null) _ = SnapAsync();
        else if (_benchPath is not null) _ = BenchAsync();
        else if (_restorePath is not null) _ = RestoreTestAsync();
        // primera vez: foto de cómo estaba el sistema antes de que Vigia toque nada (una sola vez, en segundo plano)
        if (_snapPath is null && _benchPath is null)
        {
            _ = Task.Run(() => Backups.EnsureOriginal(withRestorePoint: true));
            if (_cfg.UpdateCheck) _ = UpdateLoopAsync();
            // «Datos de uso»: contar esta sesión y enviar lo pendiente en segundo plano (Reportes.cs)
            Reportes.Enabled = Reportes.On(_cfg);
            Reportes.Abierta();
            _ = ReportesLoopAsync();
        }
    }

    async Task SnapAsync()
    {
        await Task.Delay(5000);
        if (_snapView is { Length: > 0 } v)
        {
            await _web.CoreWebView2.ExecuteScriptAsync($"window.vigiaSnap && vigiaSnap({JsonSerializer.Serialize(v)})");
            // VIGIA_SNAP_WAIT=segundos: esperar más (p. ej. para que la gráfica se llene en capturas de la web)
            var wait = int.TryParse(Environment.GetEnvironmentVariable("VIGIA_SNAP_WAIT"), out var w) && w > 0 ? w * 1000 : 12000;
            await Task.Delay(wait);
        }
        else await Task.Delay(3000);
        var metrics = await _web.CoreWebView2.ExecuteScriptAsync(
            "JSON.stringify({vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio,main:document.querySelector('main').clientHeight,scroll:document.querySelector('main').scrollHeight,text:(document.querySelector('.view:not([hidden])')||document.body).innerText.slice(0,20000)," +
            // elementos que se salen de su caja o del área principal: así se revisa el diseño sin mirar la imagen
            "bad:[...document.querySelectorAll('.view:not([hidden]) *')].filter(e=>{const r=e.getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect(),cs=getComputedStyle(e);if(!r.width)return false;return r.right>m.right+1||r.left<m.left-1||(e.scrollWidth>e.clientWidth+2&&cs.textOverflow!=='ellipsis'&&cs.overflowX!=='auto')}).slice(0,15).map(e=>e.tagName+'.'+e.className+' '+(e.innerText||'').slice(0,40)+' w='+Math.round(e.getBoundingClientRect().width))})");
        File.WriteAllText(_snapPath + ".json", $"{{\"form\":\"{ClientSize.Width}x{ClientSize.Height}\",\"web\":\"{_web.Width}x{_web.Height}\",\"page\":{System.Text.Json.JsonSerializer.Deserialize<string>(metrics)}}}");
        using (var fs = File.Create(_snapPath!))
            await _web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
        _quitting = true; Close();
    }

    /// <summary>
    /// Minimizada, Vigia no lee sensores ni dibuja: WebView2 se suspende (sus procesos quedan congelados y Windows puede
    /// sacar su memoria) y el reloj pasa de 1 s a 10 s solo para la liberación automática de RAM, que es una llamada barata.
    /// Al volver, todo arranca otra vez y se piden datos al momento.
    /// </summary>
    async Task SetRestingAsync(bool rest)
    {
        if (rest == _resting || _web.CoreWebView2 is null) return;
        if (Environment.GetEnvironmentVariable("VIGIA_NOREST") == "1") return;   // para medir el antes en --bench
        _resting = rest;
        var gen = ++_restGen;
        var core = _web.CoreWebView2;
        if (rest)
        {
            _timer.Interval = 10_000;
            core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
            _web.Visible = false;   // sin esto WebView2 no se deja suspender
            try { await core.TrySuspendAsync(); } catch { /* si no se puede, al menos ya no dibuja */ }
            // la ventana volvió mientras se dormía (abrir Vigia otra vez, clic en la barra): la suspensión llegó tarde
            // y dejaba la ventana en negro. Se despierta ya y no se recorta la memoria.
            if (gen != _restGen) { WakeWeb(); return; }
            // devolver a Windows la memoria que Vigia ya no usa
            GC.Collect(GC.MaxGeneration, GCCollectionMode.Aggressive, true, true);
            using var process = System.Diagnostics.Process.GetCurrentProcess();
            SetProcessWorkingSetSize(process.Handle, -1, -1);
        }
        else
        {
            try { core.Resume(); } catch { }
            // al volver a abrirla (desde minimizada o desde la bandeja) sale otra vez la animación de entrada;
            // se lanza antes de enseñar la ventana para que no se vea la app un instante y luego la animación.
            // Como mucho se esperan 600 ms: si la página tarda en despertar, la ventana se enseña igual (antes
            // esperaba sin límite y, si la respuesta no llegaba, Vigia se quedaba en negro).
            if (_benchPath is null && _snapPath is null)
                try
                {
                    var play = core.ExecuteScriptAsync("window.vigiaIntroPlay && vigiaIntroPlay()");
                    _ = play.ContinueWith(t => _ = t.Exception, TaskContinuationOptions.OnlyOnFaulted);
                    await Task.WhenAny(play, Task.Delay(600));
                }
                catch { }
            if (gen != _restGen) return;   // se volvió a minimizar mientras tanto
            _web.Visible = true;
            WakeWeb();
            core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal;
            _timer.Interval = ContainsFocus ? 1000 : 2000;
            await PushAsync();
        }
    }

    int _restGen;   // sube en cada cambio de reposo: lo que llegue tarde de un cambio anterior no pisa al último

    /// <summary>Página despierta y visible si la ventana está a la vista. Se puede llamar las veces que haga falta.</summary>
    void WakeWeb()
    {
        var core = _web.CoreWebView2;
        if (core is null || IsDisposed || _resting) return;
        if (!_web.Visible) _web.Visible = true;
        try { if (core.IsSuspended) core.Resume(); } catch { }
    }

    /// <summary>
    /// Red de seguridad al volver a mostrar la ventana: si sigue en reposo estando a la vista (la ventana no estaba
    /// minimizada cuando la pidieron) o la página no despertó, se arregla. Sin esto podía quedarse en negro.
    /// </summary>
    internal void EnsureAwake()
    {
        if (IsDisposed || !Visible || WindowState == FormWindowState.Minimized || _web.CoreWebView2 is null) return;
        if (_resting) _ = SetRestingAsync(false);
        else WakeWeb();
    }

    [System.Runtime.InteropServices.DllImport("kernel32.dll")]
    static extern bool SetProcessWorkingSetSize(IntPtr proc, nint min, nint max);

    /// <summary>
    /// Los ajustes con riesgo ya no están en Vigia. A quien los tenía puestos se le devuelven a como estaban,
    /// con copia de seguridad antes. Espera a que el PC esté tranquilo y nunca en mitad de un juego.
    /// </summary>
    CancellationTokenSource? _dsGuard;


    bool _pawnBusy;
    async Task PawnInstallAsync()
    {
        if (_pawnBusy || Pawn.Installed()) return;
        _pawnBusy = true;
        try
        {
            while (AutoStart.Busy()) { Send("pawnState", new { ok = false, waiting = true, error = (string?)null }); await Task.Delay(TimeSpan.FromMinutes(5)); }
            if (!Elevation.IsAdmin) { await ViaBrokerAsync("pawnInstall", new JsonObject()); return; }
            string? err = null;
            var ok = await Task.Run(() => Pawn.InstallIfMissing(out err, asked: true));
            if (ok) _tel.CpuDriverReady();
            Send("pawnState", new { ok = ok || Pawn.Installed(), waiting = false, error = err });
        }
        finally { _pawnBusy = false; }
    }

    async Task UndoRetiredAsync()
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(30));
            while (AutoStart.Busy()) await Task.Delay(TimeSpan.FromMinutes(5));
            if (Elevation.IsAdmin) await Task.Run(Tweaks.UndoRetired);
            else if (Tweaks.RetiredPending() && Elevation.Broker.Alive) await ViaBrokerAsync("undoRetired", new JsonObject());
        }
        catch { }
    }

    async Task BenchAsync()
    {
        await Task.Delay(10_000);                                   // que termine de arrancar
        var a = await Task.Run(Bench.Take);
        await Task.Delay(30_000);
        var b = await Task.Run(Bench.Take);
        WindowState = FormWindowState.Minimized;
        await Task.Delay(8_000);                                    // que se asiente la suspensión
        var c = await Task.Run(Bench.Take);
        await Task.Delay(60_000);
        var d = await Task.Run(Bench.Take);
        // al volver: tiene que leer otra vez en menos de 3 s
        WindowState = FormWindowState.Normal;
        await Task.Delay(1500);
        var t1 = await _web.CoreWebView2.ExecuteScriptAsync("window.vigiaLastTs||0");
        await Task.Delay(3000);
        var t2 = await _web.CoreWebView2.ExecuteScriptAsync("window.vigiaLastTs||0");
        var vuelve = double.TryParse(t1, out var x1) && double.TryParse(t2, out var x2) && x2 > x1;
        File.WriteAllText(_benchPath!, JsonSerializer.Serialize(new
        {
            version = Updates.Current,
            abierta = new { cpuNucleoPct = Bench.CorePct(a, b), privadaMb = b.PrivateMb, ramMb = b.WorkingMb, procesos = b.Procs },
            minimizada = new { cpuNucleoPct = Bench.CorePct(c, d), privadaMb = d.PrivateMb, ramMb = d.WorkingMb, procesos = d.Procs },
            alVolverLee = vuelve,
        }, new JsonSerializerOptions { WriteIndented = true }));
        _quitting = true; Close();
    }

    /// <summary>
    /// Prueba real de «volver a abrir Vigia estando minimizada» (Vigia.exe --restore-test salida.json): ventana fuera de
    /// la pantalla y sin botón en la barra. Minimiza, deja que la página se duerma y la vuelve a pedir por el mismo camino
    /// que una segunda copia de Vigia (ShowFromTray) o que un clic en la barra; luego mira que la página esté visible,
    /// despierta y dibujada. Caso «rápido»: se pide de nuevo a los 30 ms, con la suspensión todavía en curso.
    /// No cambia nada del PC; no lanzarla con un juego abierto (restaurar una ventana puede pedir el foco).
    /// </summary>
    async Task RestoreTestAsync()
    {
        await Task.Delay(9_000);
        var casos = new List<object>();
        async Task Caso(string nombre, int dormir, bool porBarra)
        {
            WindowState = FormWindowState.Minimized;
            await Task.Delay(dormir);
            if (porBarra) WindowState = FormWindowState.Normal;
            else await Task.Run(() => BeginInvoke(() => ShowFromTray()));   // como el aviso de la segunda copia: llega desde otro hilo
            await Task.Delay(5_000);   // animación de entrada (2,3 s) + margen
            var core = _web.CoreWebView2;
            var estado = await core.ExecuteScriptAsync(
                "JSON.stringify({vis:document.visibilityState,intro:document.documentElement.classList.contains('intro-on')," +
                "shell:!!document.querySelector('.shell'),texto:(document.querySelector('main')||document.body).innerText.length})");
            string png = Path.ChangeExtension(_restorePath!, null) + "-" + nombre + ".png";
            using (var fs = File.Create(png)) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
            double claros;
            using (var bmp = new Bitmap(png))
            {
                int n = 0, c = 0;
                for (int y = 0; y < bmp.Height; y += 8) for (int x = 0; x < bmp.Width; x += 8)
                { var px = bmp.GetPixel(x, y); n++; if (px.R + px.G + px.B > 150) c++; }
                claros = n == 0 ? 0 : Math.Round(100.0 * c / n, 1);
            }
            casos.Add(new
            {
                caso = nombre, webVisible = _web.Visible, enReposo = _resting, suspendida = core.IsSuspended,
                minimizada = WindowState == FormWindowState.Minimized,
                pagina = JsonNode.Parse(JsonSerializer.Deserialize<string>(estado)!), pixelesClarosPct = claros,
                ok = _web.Visible && !_resting && !core.IsSuspended && claros > 1,
            });
        }
        try
        {
            await Caso("segunda-copia", 8_000, false);
            await Caso("segunda-copia-rapida", 30, false);
            await Caso("barra", 8_000, true);
            await Caso("barra-rapida", 30, true);
        }
        catch (Exception e) { casos.Add(new { error = e.ToString() }); }
        File.WriteAllText(_restorePath!, JsonSerializer.Serialize(new { version = Updates.Current, casos }, new JsonSerializerOptions { WriteIndented = true }));
        _quitting = true; Close();
    }

    DateTime _updChecked = DateTime.MinValue;
    bool _procOn, _simpleBusy;
    /// <summary>La ventana de Vigia es la de delante (vale también con el foco dentro de la interfaz web).</summary>
    bool Front => IsHandleCreated && GetForegroundWindow() == Handle;
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();

    /// <summary>Envía los datos de uso y los fallos guardados: al rato de abrir y cada 6 h. Nunca molesta ni avisa.</summary>
    async Task ReportesLoopAsync()
    {
        await Task.Delay(TimeSpan.FromMinutes(2));
        while (!IsDisposed)
        {
            if (Reportes.On(_cfg))
            {
                var r = await Reportes.EnviarAsync(_cfg);
                if (r.StartsWith("enviado", StringComparison.Ordinal)) UiMessage.Note("datos de uso: " + r);
            }
            await Task.Delay(TimeSpan.FromHours(6));
        }
    }

    async Task UpdateLoopAsync()
    {
        await Task.Delay(TimeSpan.FromSeconds(20));
        for (var fails = 0; !IsDisposed;)
        {
            var u = await UpdateOnceAsync();
            // recién encendido el PC a veces aún no hay red: se mira otra vez a los 10 min (3 veces), no a las 6 h
            fails = u?.Error is not null ? fails + 1 : 0;
            await Task.Delay(fails is > 0 and <= 3 ? TimeSpan.FromMinutes(10) : TimeSpan.FromHours(6));
        }
    }

    /// <summary>Una sola consulta a GitHub; también al volver de la bandeja si pasó más de una hora.</summary>
    internal async Task<UpdateInfo?> UpdateOnceAsync()
    {
        if (!_cfg.UpdateCheck || DateTime.UtcNow - _updChecked < TimeSpan.FromMinutes(5)) return null;
        _updChecked = DateTime.UtcNow;
        if (!Updates.UpdatesAllowed && Updates.TestTag is null) return null;   // Vigia Dev no busca versiones
        var u = await Updates.CheckAsync();
        if (u.Available && !IsDisposed)
        {
            Send("update", u);
            _ = NotifyUpdateAsync(u);   // en la bandeja (arranque con Windows): aviso de Windows, como Bitwarden
        }
        return u;
    }

    internal void UpdateIfStale()
    {
        if (DateTime.UtcNow - _updChecked > TimeSpan.FromHours(1)) _ = UpdateOnceAsync();
    }

    async Task PushAsync()
    {
        if (_busy) return;
        _busy = true;
        try
        {
            TimerRes.Sync(_cfg.TimerRes);   // con batería se suelta; al enchufar vuelve
            if (_resting)   // minimizada: solo la liberación automática
            {
                var c = _cfg;
                if (c.MemAuto) await MemAutoAsync(c);
                return;
            }
            // con un juego delante (Vigia abierta detrás o en otra pantalla): nada de sensores, solo la memoria
            if (!Front && AutoStart.Busy())
            {
                var c = _cfg;
                if (c.MemAuto && await MemAutoAsync(c) is { } a) Send("memFreed", a);
                return;
            }
            if (!Elevation.IsAdmin && Elevation.Broker.Alive) await ViaBrokerAsync("telemetry", new JsonObject());   // sensores con el driver: solo con permisos
            else Send("telemetry", await Task.Run(_tel.Read));
            // cada 2 lecturas: estado de la memoria y, si toca, liberación automática
            if (_tick++ % 2 == 0)
            {
                var cfg = _cfg;
                var auto = await MemAutoAsync(cfg);
                if (auto is not null) Send("memFreed", auto);
                Send("memStatus", await Task.Run(Memory.Status));
            }
            // lo que más consume: con la vista Monitor abierta (no minimizada ni con un juego delante: eso ya volvió arriba).
            // No depende del foco: con la interfaz web el foco está en otro proceso y ContainsFocus puede ser falso,
            // y la tabla se quedaba en «Midiendo…» para siempre.
            else if (_procOn) Send("procs", await Task.Run(Procs.Sample));
        }
        catch (Exception e) { Send("error", e.Message); }
        finally { _busy = false; }
    }

    /// <summary>Liberación automática: necesita permisos. Sin ellos, solo si el ayudante ya está abierto (nunca saca UAC sola).</summary>
    async Task<object?> MemAutoAsync(Settings c)
    {
        if (Elevation.IsAdmin) return await Task.Run(() => Memory.AutoTick(c));
        // el servicio de sensores ya lo hace con sus permisos (sin UAC): no repetirlo por el ayudante
        if (SensorHost.ReadCpu().State is SensorHost.Share.Ok or SensorHost.Share.NoValue) return null;
        if (Elevation.Broker.Alive)
            await ViaBrokerAsync("memAuto", new JsonObject { ["on"] = c.MemAuto, ["threshold"] = c.MemAutoThreshold, ["interval"] = c.MemAutoIntervalMin });
        return null;   // lo que se libere llega como «memFreed» desde el ayudante
    }

    /// <summary>
    /// Manda una operación de la lista cerrada al ayudante con permisos (lo abre si hace falta: aviso de UAC).
    /// Lo que el ayudante va contando llega a la interfaz igual que antes; al final se vuelven a leer aquí (sin permisos)
    /// las listas que cambian. Si no se pudo, la pantalla recibe su «terminado» con el motivo.
    /// </summary>
    async Task ViaBrokerAsync(string cmd, JsonObject msg)
    {
        if (cmd == "simpleRun") { if (_simpleBusy) return; _simpleBusy = true; }
        var seen = new HashSet<string>();
        try
        {
            string? err;
            try
            {
                // lo automático (sensores, memoria, deshacer retirados) solo usa un ayudante ya abierto: si acaba de cerrarse
                // por inactividad, no se vuelve a pedir UAC sin que la persona haya pulsado nada
                var b = Elevation.Background.Contains(cmd) ? Elevation.Broker.Existing : await Elevation.Broker.EnsureAsync();
                if (b is null) return;
                err = await b.RunAsync(cmd, msg, (t, p) => { try { BeginInvoke(() => { seen.Add(t); OnBrokerEvent(t, p); }); } catch { } });
            }
            catch (Elevation.Denied d) { err = d.Message; }
            if (err is not null)
            {
                if (AdminOps.Failed(cmd, msg, err) is { } f && !seen.Contains(f.Type)) Send(f.Type, f.Payload);
                else if (cmd is not ("telemetry" or "memAuto" or "undoRetired")) Send("error", err);
                UiMessage.Note($"ayudante: {cmd}: {err}");
            }
            await AfterAdminAsync(cmd);
        }
        finally { if (cmd == "simpleRun") _simpleBusy = false; }
    }

    /// <summary>Restos de todo el equipo tras desinstalar, por el ayudante con permisos. Si no estaba abierto, Windows pide
    /// permiso (UAC) una vez; si dices que no o falla, lo de todo el equipo se queda como estaba y se dice.</summary>
    async Task<(LeftoverScan, LeftoverDone?)> MachineLeftoversAsync(Win32App before, LeftoverScan scan, LeftoverDone? done)
    {
        string? err; JsonElement? got = null;
        try
        {
            var b = await Elevation.Broker.EnsureAsync();
            err = await b.RunAsync("appsLeftMachine", new JsonObject { ["key"] = before.Key, ["name"] = before.Name, ["publisher"] = before.Publisher, ["location"] = before.Location },
                (t, p) => { if (t == "appsLeftMachine") got = p.Clone(); });
        }
        catch (Elevation.Denied d) { err = d.Message; }
        catch (Exception ex) { err = ex.Message; }
        try
        {
            if (err is null && got is { } g && g.TryGetProperty("scan", out var gs))
            {
                var ms = gs.Deserialize<LeftoverScan>(Program.Json)!;
                var md = g.TryGetProperty("done", out var gd) && gd.ValueKind == JsonValueKind.Object ? gd.Deserialize<LeftoverDone>(Program.Json) : null;
                return Leftovers.Merge((scan, done), (ms, md));
            }
        }
        catch (Exception ex) { err = ex.Message; }
        UiMessage.Note($"ayudante: {"appsLeftMachine"}: {err}");
        return (scan, Leftovers.WithNote(scan, done, "Lo de todo el equipo se quedó: hace falta tu permiso de administrador."));
    }

    async Task RefreshGamesAsync()
    {
        try { Send("games", await Task.Run(GamesPayload)); }
        catch (Exception ex) { UiMessage.Note(ex.Message); }
    }

    void OnBrokerEvent(string type, JsonElement p)
    {
        switch (type)
        {
            case "pong": break;
            case "_memAuto":
                var on = p.ValueKind == JsonValueKind.Object && p.TryGetProperty("on", out var o) && o.ValueKind == JsonValueKind.True;
                _cfg.MemAuto = on; if (on) _cfg.MemAutoThreshold = 60; _cfg.Save();
                Send("settings", SettingsPayload());
                break;
            case "_fpsFinished":
            case "_latFinished":
                _ = RefreshGamesAsync();
                break;
            case "_pawn":
                if (p.TryGetProperty("ok", out var ready) && ready.ValueKind == JsonValueKind.True) _tel.CpuDriverReady();
                Send("pawnState", new { ok = p.TryGetProperty("ok", out var k) && k.ValueKind == JsonValueKind.True, waiting = false,
                    error = p.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.String ? e.GetString() : null });
                break;
            case "drvRp":   // el punto lo creó el ayudante: la ventana lo anota antes de dejar abrir el instalador
                if (p.ValueKind == JsonValueKind.Object && p.TryGetProperty("ok", out var rok) && rok.ValueKind == JsonValueKind.True
                    && p.TryGetProperty("id", out var rid) && rid.ValueKind == JsonValueKind.String) Drivers.MarkRestorePoint(rid.GetString()!);
                Send(type, p);
                break;
            case "autoStartRepaired":
                Send("settings", SettingsPayload());
                break;
            default:
                Send(type, p);
                break;
        }
    }

    /// <summary>Lo que la interfaz volvía a leer después de cada operación (todo de lectura, sin permisos).</summary>
    async Task AfterAdminAsync(string cmd)
    {
        switch (cmd)
        {
            case "secEnable" or "secScan": Send("sec", await Task.Run(Security.Status)); break;
            case "secMit": Send("secPos", await Task.Run(Security.Posture)); break;
            case "netSetDns" or "netUndoDns" or "netClearDns" or "netFix" or "netRenew": Send("netInfo", await Task.Run(Net.Read)); break;
            case "startupOffAll" or "startupRemove" or "startupSet": Send("startup", await Task.Run(Startup.List)); break;
            case "tweaksApply" or "tweaksRevert" or "undoRetired":
                Send("tweaks", new { items = await Task.Run(Tweaks.List), restorePoints = await Task.Run(RestorePoint.Count), laptop = Suggestions.HasBattery() });
                break;
            case "bloatRemove": Send("bloat", await Task.Run(Debloat.List)); break;
            case "backupRestore": Send("backups", await Task.Run(Backups.List)); break;
            case "sugFix": Send("suggest", await Task.Run(() => Suggestions.Run(_tel))); break;
        }
    }

    bool _fpsHooked, _latHooked;
    static object GamesPayload() => new { rig = Rig.Checks(), library = GameLibrary.WithIcons(GameLibrary.List()), fortnite = Games.Fortnite(), fps = new { state = Fps.State, history = Fps.History() }, latency = LatencyPayload() };
    static object LatencyPayload() { var h = Latency.History(); return new { state = Latency.Current, history = h, explain = Latency.ExplainAll(h) }; }

    System.Windows.Forms.Timer? _devTimer;
    /// <summary>Windows avisa varias veces por cada memoria: se espera a que se calme (1 s) y se avisa una vez a la UI.</summary>
    void DeviceChanged()
    {
        if (_devTimer is null)
        {
            _devTimer = new System.Windows.Forms.Timer { Interval = 1000 };
            _devTimer.Tick += (_, _) => { _devTimer.Stop(); try { Send("usbChanged", new { }); } catch { } };
        }
        _devTimer.Stop(); _devTimer.Start();
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x00FF) Drift.Feed(m.WParam, m.LParam);   // WM_INPUT: solo llega mientras se miden los Hz del ratón
        // WM_DEVICECHANGE: se puso o se quitó algo (también una memoria sin formato, que no trae volumen).
        // La UI vuelve a mirar los USB solo si está en «Windows ISO» y no está grabando.
        else if (m.Msg == 0x0219 && (long)m.WParam is 0x0007 or 0x8000 or 0x8004) DeviceChanged();
        base.WndProc(ref m);
    }

    /// <summary>Claves del inventario que manda la interfaz (nunca se pasan a PowerShell: se buscan en el inventario leído).</summary>
    static List<string> AppsIds(JsonNode? n) =>
        (n as JsonArray ?? []).Select(x => x is JsonValue v && v.TryGetValue<string>(out var s) ? s : null)
            .Where(s => s is { Length: > 0 and <= 300 } && !s.Any(char.IsControl))   // el plan solo acepta claves que existen en el inventario
            .Select(s => s!).Distinct(StringComparer.OrdinalIgnoreCase).Take(500).ToList();

    static PlanRequest AppsRequest(JsonNode? msg)
    {
        var mode = (string?)msg?["mode"] is { } m && AppPlanner.Modes.Contains(m) ? m : "safe";
        var deprov = new HashSet<string>(AppsIds(msg?["deprovision"]), StringComparer.OrdinalIgnoreCase);
        return new PlanRequest(mode, AppsIds(msg?["keys"]).Select(k => (k, mode == "advanced" && deprov.Contains(k))).ToList());
    }

    object SettingsPayload() => new { cfg = _cfg, lab = Tweaks.Lab, autoStart = AutoStart.Enabled(), protectZones = Protections.Zones,
        protectDefault = Protections.Defaults(), hasBattery = Protections.HasBattery(), termsVersion = Protections.TermsVersion, timer = TimerRes.Status() };
    static object TweaksPayload() => new { items = Tweaks.List(), restorePoints = RestorePoint.Count(), laptop = Suggestions.HasBattery() };

    void Send(string type, object payload) =>
        _web.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(new { type, payload }, Program.Json));

    async void OnMessage(object? s, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            // origen real del documento, tamaño y forma: lo de app.js no basta
            var msg = UiMessage.Accept(e.Source, e.WebMessageAsJson, out var why);
            if (msg is null) { UiMessage.Note($"mensaje de la interfaz rechazado ({why})"); return; }
            // Lo que necesita administrador va al ayudante (lista cerrada). Las de lectura siguen aquí, sin permisos.
            var cmd0 = (string?)msg["cmd"] ?? "";
            Reportes.Accion(cmd0);
            if (!Elevation.IsAdmin && AdminOps.Names.Contains(cmd0) && !(cmd0 == "sugFix" && ((string?)msg["fix"] ?? "").StartsWith("hz:"))
                && !(AdminOps.Soft.Contains(cmd0) && !Elevation.Broker.Alive))
            {
                await ViaBrokerAsync(cmd0, msg);
                return;
            }
            switch (cmd0)
            {
                case "cleanScan":
                    Send("cleanScan", await Task.Run(Cleanup.Scan));
                    break;
                case "cleanRun":
                    var ids = msg["ids"]!.AsArray().Select(x => (string)x!).ToList();
                    Send("cleanRun", await Task.Run(() => Cleanup.Run(ids)));
                    break;
                case "healthScan":
                    Send("healthScan", await Task.Run(() => Health.Scan(_tel)));
                    break;
                case "suggest":
                    // la revisión sola (al abrir) solo con Vigia delante y sin juego: hace pings, WMI y lee discos.
                    // Si no, espera a la próxima vez que mires Vigia o a que pulses «Analizar».
                    if ((bool?)msg["auto"] == true && (AutoStart.Busy() || Form.ActiveForm != this)) break;
                    // a la vez que el resto: unos segundos mirando el ratón y los sticks, sin pedirle nada al usuario
                    var sense = Task.Run(() => Drift.Sense(this, 3000));
                    var srep = await Task.Run(() => Suggestions.Run(_tel));
                    Send("suggest", Suggestions.WithInput(srep, await sense));
                    break;
                case "diagRun":
                    Send("diagRun", await Task.Run(() => Diagnostics.Run(7)));
                    break;
                case "secGet":
                    Send("sec", await Task.Run(Security.Status));
                    Send("secPos", await Task.Run(Security.Posture));
                    break;
                case "secOpen":
                    // solo una clave de la lista cerrada de Security.Pages; nunca una ruta ni una URL del frontend
                    Security.OpenPage((string?)msg["page"] ?? "");
                    break;
                case "netRead":
                    Send("netInfo", await Task.Run(Net.Read));
                    break;
                case "netMeasure":
                    Send("netMeasure", await Task.Run(() => Net.RunMeasure(40)));
                    break;
                case "netSpeed":   // solo con el botón: baja y sube datos de relleno al servidor de velocidad de Cloudflare
                    Send("netSpeed", await NetSpeed.Run(new Progress<NetSpeed.Live>(l => Send("netSpeedLive", l))));
                    break;
                case "netDnsBench":
                    Send("netDnsBench", await Task.Run(Net.RunDns));
                    break;
                case "netGameDns":   // solo mide; no cambia el DNS
                    var gid = (string?)msg["game"] ?? "";
                    Send("netGameDns", await Task.Run(() => NetGame.Run(gid)));
                    break;
                case "netFlush":   // como «ipconfig /flushdns»: sin permisos
                    Send("netDone", await Task.Run(Net.FlushDns));
                    Send("netInfo", await Task.Run(Net.Read));
                    break;
                case "netSetDns" or "netUndoDns" or "netClearDns" or "netFix" or "netRenew":
                    var ncmd = (string?)msg["cmd"]; var nid = (string?)msg["id"] ?? "";
                    Send("netDone", await Task.Run(() => ncmd == "netSetDns" ? Net.SetDns(nid) : ncmd == "netUndoDns" ? Net.UndoDns() : ncmd == "netClearDns" ? Net.ClearDns() : ncmd == "netRenew" ? Net.RenewIp() : Net.Fix(nid)));
                    Send("netInfo", await Task.Run(Net.Read));
                    break;
                case "secMit":
                    Send("secDone", await Task.Run(Security.RestoreMitigations));
                    Send("secPos", await Task.Run(Security.Posture));
                    break;
                case "secEnable":
                case "secScan":
                    var secCmd = (string?)msg["cmd"];
                    Send("secDone", await Task.Run(() => secCmd == "secEnable"
                        ? Security.Enable(p => BeginInvoke(() => Send("secProgress", p)))
                        : Security.UpdateAndScan(p => BeginInvoke(() => Send("secProgress", p)))));
                    Send("sec", await Task.Run(Security.Status));
                    break;
                case "optStatus":
                    var analyze = (bool?)msg["analyze"] ?? false;
                    Send("optStatus", await Task.Run(() => Optimize.Status(analyze)));
                    break;
                case "optRun":
                    var letter = (string)msg["letter"]!;
                    // el progreso llega desde otro hilo: volver al hilo de la UI para hablar con WebView2
                    var res = await Task.Run(() => Optimize.RunAsync(letter, p => BeginInvoke(() => Send("optProgress", p))));
                    Send("optDone", res);
                    // si terminó bien, se vuelve a medir solo esa unidad (en SSD no hace nada)
                    Send("optStatus", await Task.Run(() => Optimize.Status(res.Ok, letter)));
                    break;
                case "optCancel":
                    Optimize.Cancel();
                    break;
                case "memFree":
                    var o = msg["opts"]?.Deserialize<MemOptions>(Program.Json) ?? MemOptions.Safe;
                    Send("memFreed", await Task.Run(() => Memory.Free(o)));
                    break;
                case "autoStartSet":
                    var (aok, amsg) = await Task.Run(() => AutoStart.Set((bool?)msg["on"] ?? false));
                    // queda la tarea antigua (con permisos de administrador): quitarla necesita permiso; lo pidió la persona al tocar el interruptor
                    if (aok && !Elevation.IsAdmin && await Task.Run(AutoStart.LegacyTask) is not null)
                        await ViaBrokerAsync("autoStartRepair", new JsonObject());
                    Send("autoStart", new { ok = aok, message = amsg == "legacy" ? null : amsg, on = AutoStart.Enabled() });
                    break;
                case "startupOffAll":
                    Send("startupAll", await Task.Run(Startup.OffAll));
                    Send("startup", await Task.Run(Startup.List));
                    break;
                case "settingsGet":
                    Send("settings", SettingsPayload());
                    break;
                // «Datos de uso»: la interfaz dice qué pantalla se abrió, y «Ver» enseña lo que saldría del PC
                case "uso":
                    Reportes.Pantalla((string?)msg["vista"]);
                    break;
                case "telVista":
                    Send("telVista", new { texto = Reportes.Vista(_cfg), on = Reportes.On(_cfg) });
                    break;
                case "settingsSet":
                    var next = msg["cfg"].Deserialize<Settings>(Program.Json);
                    if (next is not null)
                    {
                        next.MemAutoThreshold = Math.Clamp(next.MemAutoThreshold, 50, 98);
                        next.MemAutoIntervalMin = Math.Clamp(next.MemAutoIntervalMin, 1, 120);
                        // el permiso para el driver solo sale del aviso de Monitor (pawnAnswer), no de guardar ajustes
                        next.PawnConsent = _cfg.PawnConsent;
                        next.AutoStartDefaultDone = _cfg.AutoStartDefaultDone || next.AutoStartDefaultDone;
                        next.Protect = next.Protect is null ? null : Protections.Clean(next.Protect);
                        next.Terms = next.Terms == Protections.TermsVersion ? next.Terms : _cfg.Terms;
                        // el número de la instalación y la fecha del último envío no salen de la interfaz
                        next.ReportId = _cfg.ReportId; next.ReportesEnviado = _cfg.ReportesEnviado; next.ReportesInstalador = _cfg.ReportesInstalador;
                        var reportesOff = _cfg.Reportes && !next.Reportes;
                        var protectChanged = !(next.Protect ?? Protections.Defaults()).SequenceEqual(_cfg.Protect ?? Protections.Defaults());
                        _cfg = next; _cfg.Save();
                        Reportes.Enabled = Reportes.On(_cfg);
                        // al apagarlo se borra lo que estuviera guardado esperando (nada se queda en el disco)
                        if (reportesOff) Reportes.Olvidar();
                        TimerRes.Sync(_cfg.TimerRes);
                        if (protectChanged) Send("tweaks", await Task.Run(TweaksPayload));
                    }
                    Send("settings", SettingsPayload());
                    break;
                case "tweaksList":
                    Send("tweaks", await Task.Run(TweaksPayload));
                    break;
                case "tweaksApply":
                case "tweaksRevert":
                    var tids = msg["ids"]!.AsArray().Select(x => (string)x!).ToList();
                    var batch = (string?)msg["cmd"] == "tweaksApply" ? await Task.Run(() => Tweaks.Apply(tids, safeBatch: (bool?)msg["safeBatch"] == true, progress: p => BeginInvoke(() => Send("tweaksProgress", p)))) : await Task.Run(() => Tweaks.Revert(tids, progress: p => BeginInvoke(() => Send("tweaksProgress", p))));
                    Send("tweaksDone", batch);
                    Send("tweaks", new { items = await Task.Run(Tweaks.List), restorePoints = await Task.Run(RestorePoint.Count), laptop = Suggestions.HasBattery() });
                    break;
                case "bloatList":
                    Send("bloat", await Task.Run(Debloat.List));
                    break;
                case "bloatRemove":
                    // lista corta antigua (modo seguro: solo tu usuario, mismas comprobaciones que la vista Apps)
                    var bids = AppsIds(msg["ids"]);
                    Send("bloatDone", await Task.Run(() => Debloat.Remove(bids)));
                    Send("bloat", await Task.Run(Debloat.List));
                    break;
                // Vista Apps: operaciones identificadas; la interfaz solo manda claves del inventario y el modo, nunca órdenes
                case "appsScan":
                    Send("apps", await Task.Run(() => Debloat.View(force: (bool?)msg["force"] == true)));
                    break;
                case "appsPreview":
                    Send("appsPlan", await Task.Run(() => Debloat.Preview(AppsRequest(msg))));
                    break;
                case "appsRun":
                    var areq = AppsRequest(msg);
                    var atok = (string?)msg["token"] ?? "";
                    if (areq.Items.Any(i => i.Deprovision) || areq.Mode != "safe")
                        await Task.Run(() => RestorePoint.Create("Vigia: antes de quitar apps"));
                    var ares = await Task.Run(() => Debloat.Run(areq, atok, st => BeginInvoke(() => Send("appsStep", st))));
                    Send("appsDone", ares);
                    Send("apps", await Task.Run(() => Debloat.View(force: true)));
                    break;
                case "appsCancel":
                    Debloat.Cancel();
                    break;
                case "appsRestore":
                    var hid = (string?)msg["id"] ?? "";
                    if (!System.Text.RegularExpressions.Regex.IsMatch(hid, "^[0-9a-f]{12}$")) { Send("appsRestored", new { ok = false, message = "id" }); break; }
                    var (rok, rmsg) = await Task.Run(() => Debloat.Restore(hid));
                    Send("appsRestored", new { ok = rok, message = rmsg });
                    Send("apps", await Task.Run(() => Debloat.View(force: true)));
                    break;
                case "appsExport":
                    try { Send("appsExported", new { ok = true, path = await Task.Run(Debloat.Export) }); }
                    catch (Exception ex) { Send("appsExported", new { ok = false, path = ex.Message }); }
                    break;
                case "appsSettings":
                    // programas clásicos: se abre la página de Windows; la desinstalación la confirma el usuario ahí
                    try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("ms-settings:appsfeatures") { UseShellExecute = true }); } catch { }
                    break;
                case "appsUninstall":
                    // programa clásico, uno a la vez: se abre SU desinstalador con tus permisos (no por el ayudante con permisos)
                    var ukey = (string?)msg["key"] ?? "";
                    if (ukey.Length is 0 or > 300) { Send("appsUninstalled", new { key = ukey, state = "failed", message = "key" }); break; }
                    // foto de antes (nombre, editor, carpeta): después de desinstalar ya no está en el registro
                    var ubefore = await Task.Run(() => Win32Reader.Read().FirstOrDefault(w => w.Key == ukey));
                    var (ust, umsg) = await Task.Run(() => ProgramUninstall.Run(ukey));
                    Send("appsUninstalled", new { key = ukey, state = ust, message = umsg });
                    // los restos se quitan solos al desinstalar (carpetas a la Papelera, registro con copia): no hay lista que marcar
                    if (ust == "uninstalled" && ubefore is not null)
                    {
                        var (lscan, ldone) = await Task.Run(() => Leftovers.AfterUninstall(ubefore, Win32Reader.Read()));
                        // lo de todo el equipo (Archivos de programa, ProgramData, HKLM) lo quita el ayudante con permisos, en el mismo paso
                        if (!Elevation.IsAdmin && lscan.Items.Any(Leftovers.NeedsAdmin)) (lscan, ldone) = await MachineLeftoversAsync(ubefore, lscan, ldone);
                        Send("appsLeftAuto", new { scan = lscan, done = ldone });
                    }
                    if (ust is "uninstalled" or "gone" or "still-there") Send("apps", await Task.Run(() => Debloat.View(force: true)));
                    break;
                case "appsForce":
                    // desinstalador roto o que ya no existe: solo se buscan sus restos y su entrada; nada se quita sin marcarlo
                    var fkey = (string?)msg["key"] ?? "";
                    var fapp = fkey.Length is 0 or > 300 ? null : await Task.Run(() => Win32Reader.Read().FirstOrDefault(w => w.Key == fkey));
                    if (fapp is null || AppClassifier.ClassifyWin32([fapp])[0] is not { Broken: true }) { Send("appsLeftovers", new { token = "", key = fkey, program = fapp?.Name ?? "", mode = "force", items = Array.Empty<Leftover>(), error = "Ese programa tiene su desinstalador: usa «Desinstalar»." }); break; }
                    Send("appsLeftovers", await Task.Run(() => Leftovers.Scan(fapp, Win32Reader.Read(), "force")));
                    break;
                case "appsLeftClean":
                    var ltok = (string?)msg["token"] ?? "";
                    var lids = (msg["ids"] as System.Text.Json.Nodes.JsonArray ?? []).Select(x => (string?)x).OfType<string>()
                        .Where(x => System.Text.RegularExpressions.Regex.IsMatch(x, "^[fr][0-9]{1,4}$")).Take(500).ToHashSet();
                    if (!System.Text.RegularExpressions.Regex.IsMatch(ltok, "^[0-9a-f]{16}$")) { Send("appsLeftDone", new LeftoverDone(ltok, "", 0, 0, 0, ["token"], null, false)); break; }
                    Send("appsLeftDone", await Task.Run(() => Leftovers.Remove(ltok, lids)));
                    Send("apps", await Task.Run(() => Debloat.View(force: true)));
                    break;
                case "appsLeftOpen":
                    var otok = (string?)msg["token"] ?? ""; var oid = (string?)msg["id"] ?? "";
                    if (System.Text.RegularExpressions.Regex.IsMatch(otok, "^[0-9a-f]{16}$") && System.Text.RegularExpressions.Regex.IsMatch(oid, "^f[0-9]{1,4}$"))
                        Leftovers.Open(otok, oid);
                    break;
                case "wallGet":
                    Send("wall", Wallpaper.Status());
                    break;
                case "wallSet":
                    Send("wallDone", await Task.Run(Wallpaper.Apply));
                    Send("wall", Wallpaper.Status());
                    break;
                case "ptrGet":
                    Send("ptr", MousePointer.Status());
                    break;
                case "ptrSet":   // puntero dibujado en la interfaz: un PNG cuadrado y dónde está la punta (0 a 1)
                    var ppng = (string?)msg["png"];
                    double PtrNum(string k) => msg[k] is JsonValue ptrJv && ptrJv.TryGetValue<double>(out var ptrD) ? ptrD : double.NaN;
                    var (phx, phy) = (PtrNum("hx"), PtrNum("hy"));
                    var ppx = msg["pixel"] is JsonValue ptrPv && ptrPv.TryGetValue<bool>(out var ptrPb) && ptrPb;
                    var phand = msg["hand"] is JsonValue ptrHv && ptrHv.TryGetValue<bool>(out var ptrHb) && ptrHb;
                    Send("ptrDone", await Task.Run(() => MousePointer.Apply(ppng, phx, phy, ppx, phand)));
                    Send("ptr", MousePointer.Status());
                    break;
                case "ptrWin":
                    Send("ptrDone", await Task.Run(MousePointer.UseWindows));
                    Send("ptr", MousePointer.Status());
                    break;
                case "toolsList":
                    Send("tools", new { items = await Task.Run(Toolbox.List) });
                    break;
                case "hwGet":
                    Send("hw", await Task.Run(HwPanel.Get));
                    break;
                case "hwBench":   // prueba de velocidad propia: solo al pulsar el botón, nunca sola
                    Send("hwBench", new { running = true });
                    try { Send("hwBench", new { done = await Task.Run(() => HwPanel.Run()), history = HwPanel.History() }); }
                    catch (Exception hx) { Send("hwBench", new { error = hx is InvalidOperationException ? hx.Message : "No se pudo medir." }); }
                    break;
                case "sugOpen":   // botones de las sugerencias: la clave de una página fija (Suggestions.Pages) o «board»
                    var okey = (string?)msg["key"] ?? "";
                    if (okey == "board")
                    {
                        var surl = (await Task.Run(Bios.Get)).Fw.SupportUrl;
                        if (surl is not null) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(surl) { UseShellExecute = true });
                        else Suggestions.OpenPage("wu-drivers");
                    }
                    else Suggestions.OpenPage(okey);
                    break;
                case "toolOpen":
                    var tid = (string?)msg["id"] ?? "";
                    Send("toolDone", tid == "restorepoint" ? await Task.Run(() => Toolbox.Open(tid)) : Toolbox.Open(tid));
                    break;
                case "toolInstall":
                    Send("toolDone", Toolbox.Install((string?)msg["id"] ?? ""));
                    break;
                case "startupList":
                    Send("startup", await Task.Run(Startup.List));
                    break;
                case "simplePlan":
                    var sa = msg["answers"].Deserialize<Simple.Answers>(Program.Json) ?? new();
                    Send("simplePlan", await Task.Run(() => Simple.Build(sa)));
                    break;
                case "simpleRun":
                    if (_simpleBusy) break;
                    _simpleBusy = true;
                    try
                    {
                        var ra = msg["answers"].Deserialize<Simple.Answers>(Program.Json) ?? new();
                        var rep = await Task.Run(() => Simple.Run(Simple.Build(ra), st => BeginInvoke(() => Send("simpleStep", st)),
                            on => BeginInvoke(() => { _cfg.MemAuto = on; if (on) _cfg.MemAutoThreshold = 60; _cfg.Save(); Send("settings", SettingsPayload()); })));
                        if (rep.Applied > 0 || rep.AppsRemoved > 0) HwPanel.MarkSimple(DateTime.UtcNow);   // para Equipo › Velocidad: antes y después
                        Send("simpleDone", rep);
                    }
                    finally { _simpleBusy = false; }
                    break;
                case "procWatch":
                    _procOn = (bool)msg["on"]!;
                    if (_procOn) { Procs.Reset(); _ = Task.Run(Procs.Sample); }
                    break;
                case "procClose":
                    var pexe = (string)msg["exe"]!;
                    Send("procDone", await Task.Run(() => Procs.Close(pexe)));
                    break;
                case "procReveal":
                    var rexe = (string)msg["exe"]!;
                    await Task.Run(() => Procs.Reveal(rexe));
                    break;
                case "startupRemove":
                    Send("startupDone", await Task.Run(() => Startup.Remove((string)msg["id"]!)));
                    Send("startup", await Task.Run(Startup.List));
                    break;
                case "startupSet":
                    var sid = (string)msg["id"]!; var son = (bool)msg["on"]!;
                    Send("startupDone", await Task.Run(() => Startup.Set(sid, son)));
                    Send("startup", await Task.Run(Startup.List));
                    break;
                case "backupsList":
                    Send("backups", await Task.Run(Backups.List));
                    break;
                case "backupRestore":
                    var bid = (string)msg["id"]!;
                    Send("backupDone", await Task.Run(() => Backups.Restore(bid)));
                    Send("backups", await Task.Run(Backups.List));
                    break;
                case "displayStatus":
                    Send("display", Display.Status());
                    break;
                case "displayStretch":
                    var dw = (int)msg["w"]!; var dh = (int)msg["h"]!;
                    var dg = msg["games"]?.GetValue<bool>() ?? false;
                    var dhz = msg["hz"]?.GetValue<int>() ?? 0;
                    var sdone = await Task.Run(() => Display.Stretch(dw, dh, dg, dhz));
                    Send("displayDone", sdone);
                    Send("display", Display.Status());
                    // red de seguridad aquí y no solo en la página: si la ventana está minimizada, WebView2 duerme
                    // su cuenta atrás y la pantalla podría quedarse en negro sin volver
                    _dsGuard?.Cancel(); _dsGuard = null;
                    if (sdone.Ok && sdone.Pending)
                    {
                        var g = _dsGuard = new CancellationTokenSource();
                        _ = Task.Delay(TimeSpan.FromSeconds(20), g.Token).ContinueWith(t =>
                        {
                            if (t.IsCanceled) return;
                            BeginInvoke(() => { if (_dsGuard != g) return; _dsGuard = null; Send("displayDone", Display.Restore()); Send("display", Display.Status()); });
                        }, TaskScheduler.Default);
                    }
                    break;
                case "displayKeep":
                    _dsGuard?.Cancel(); _dsGuard = null;
                    break;
                case "displayRestore":
                    _dsGuard?.Cancel(); _dsGuard = null;
                    Send("displayDone", Display.Restore());
                    Send("display", Display.Status());
                    break;
                case "version":
                    Send("canal", new { dev = Canal.Dev, nombre = Canal.Nombre });
                    Send("update", new UpdateInfo(Updates.Current.ToString(), null, false, null, File.Exists(Updates.PuentePath), null));
                    break;
                case "updateCheck":
                    Send("update", Updates.UpdatesAllowed ? await Updates.CheckAsync() : Updates.DevInfo());
                    break;
                case "supportReport":   // solo al pulsar «Copiar reporte»; no se envía a ningún sitio
                    Send("supportReport", new { text = await Task.Run(SupportReport.Build) });
                    break;
                case "uninstallInfo":
                    { var (uc, up) = Updates.UninstallInfo(); Send("uninstallInfo", new { can = uc, purge = up }); }
                    break;
                case "uninstall":   // Configuración › Desinstalar, ya confirmado en la pantalla
                    var unErr = Updates.StartUninstall((bool?)msg["purge"] ?? false);
                    if (unErr is null) { UiMessage.Note("desinstalar: abierto el instalador" + (((bool?)msg["purge"] ?? false) ? ", con los datos" : "")); _quitting = true; Close(); }
                    else Send("uninstallDone", new { ok = false, message = unErr });
                    break;
                case "updateTimeout":   // la pantalla se cansó de esperar (90 s): solo se anota, no cambia nada
                    UiMessage.Note("actualizaciones: la pantalla esperó 90 s sin respuesta y soltó el botón");
                    break;
                case "sensorRepair":
                    // vuelve a poner «Sensores de Vigia» con Puente (un UAC); Vigia Dev se repara con tools/dev.sh --instalar
                    if (!Updates.UpdatesAllowed) { Send("update", Updates.DevInfo()); break; }
                    var (rp, rerr) = await Updates.PreparePuenteAsync();
                    if (rerr is not null) { Send("update", (await Updates.CheckAsync()) with { Error = rerr }); break; }
                    if (Updates.StartPuente(repair: true, path: rp)) { _quitting = true; Close(); }
                    break;
                case "updateRun":
                    if (!Updates.UpdatesAllowed) { Send("update", Updates.DevInfo()); break; }
                    var (pp, perr) = await Updates.PreparePuenteAsync();
                    if (perr is not null) { Send("update", (await Updates.CheckAsync()) with { Error = perr }); break; }
                    if (Updates.StartPuente(path: pp)) { _quitting = true; Close(); }   // salir de verdad, no a la bandeja
                    else Send("update", (await Updates.CheckAsync()) with { Error = "No pude abrir el instalador de Vigia." });
                    break;
                case "gamesGet":
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "gameSet":   // «Tus juegos»: una opción de Windows para un juego de la lista (por id, nunca una ruta)
                    var gsId = (string?)msg["id"] ?? ""; var gsWhat = (string?)msg["what"] ?? ""; var gsOn = (bool?)msg["on"] ?? false;
                    var gsr = await Task.Run(() => GameLibrary.Set(gsId, gsWhat, gsOn));
                    Send("gameDone", new { ok = gsr.Ok, message = gsr.Message, lib = true });
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "gamePrio":   // con Vigia ya como administrador; si no, va por el ayudante (AdminOps)
                    var gpr = await Task.Run(() => GameLibrary.SetPrio((string?)msg["id"] ?? "", (bool?)msg["on"] ?? false));
                    Send("gameDone", new { ok = gpr.Ok, message = gpr.Message, lib = true });
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "gameAdd":   // «Tus juegos»: tú eliges el .exe del juego en el explorador
                    string? gaPath = null;
                    using (var ofd = new OpenFileDialog { Filter = Tr.T("pickGameFilter", Tr.Lang(_cfg)), Title = Tr.T("pickGame", Tr.Lang(_cfg)), CheckFileExists = true, DereferenceLinks = true })
                        if (ofd.ShowDialog(this) == DialogResult.OK) gaPath = ofd.FileName;
                    if (gaPath is null) break;
                    var gar = await Task.Run(() => GameLibrary.AddManual(gaPath));
                    Send("gameDone", new { ok = gar.Ok, message = gar.Message, lib = true });
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "gameRemove":   // quitar de la lista uno agregado a mano (por id)
                    var grId = (string?)msg["id"] ?? "";
                    var grr = await Task.Run(() => GameLibrary.RemoveManual(grId));
                    Send("gameDone", new { ok = grr.Ok, message = grr.Message, lib = true });
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "gameFolder":   // abrir la carpeta del juego con el .exe marcado (por id, nunca una ruta)
                    if (await Task.Run(() => GameLibrary.ExeOf((string?)msg["id"] ?? "")) is { } gfExe && File.Exists(gfExe))
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Tweaks.Sys("explorer.exe"), $"/select,\"{gfExe}\"") { UseShellExecute = false });
                    else Send("gameDone", new { ok = false, message = "No encontré la carpeta de ese juego.", lib = true });
                    break;
                case "plansGet":   // planes de energía de Windows, solo lectura
                    Send("plans", await Task.Run(PowerPlans.Read));
                    break;
                case "planUse":   // usar otro plan (con copia de cuál se usaba); no crea ni borra planes
                    Send("planDone", await Task.Run(() => PowerPlans.Use((string?)msg["id"] ?? "")));
                    Send("plans", await Task.Run(PowerPlans.Read));
                    Send("tweaks", await Task.Run(TweaksPayload));
                    break;
                case "nvGet":   // ajustes 3D globales del driver de NVIDIA, solo lectura
                    Send("nv", await Task.Run(NvDrs.Read));
                    break;
                case "nvApply":   // cambia solo los de la lista, con copia antes (clave → valor; null = de fábrica)
                {
                    var nvWant = new Dictionary<string, uint?>();
                    if (msg["set"] is JsonObject nvSet)
                        foreach (var (k, v) in nvSet)
                            nvWant[k] = v is JsonValue jv && jv.TryGetValue<long>(out var lv) && lv is >= 0 and <= uint.MaxValue ? (uint)lv : v is null ? null : uint.MaxValue - 1;
                    var nvTitle = (string?)msg["title"] switch { "play" => "NVIDIA: ajustes para jugar", "factory" => "NVIDIA: de fábrica", _ => "NVIDIA: ajustes del driver" };
                    Send("nvDone", await Task.Run(() => NvDrs.Apply(nvWant, nvTitle)));
                    Send("nv", await Task.Run(NvDrs.Read));
                    break;
                }
                case "rigKeep":
                    Send("sugDone", Rig.Keep());
                    break;
                case "sugFix":
                    var sfix = (string?)msg["fix"] ?? "";
                    var sGames = (string?)msg["from"] == "games";   // pulsado en Juegos: se repinta también «Tu PC para jugar»
                    if (msg["fixes"] is JsonArray sall)   // «Arreglar lo posible»: varios de una vez, una sola revisión al final
                    {
                        var (fxOk, fxMsg) = await Task.Run(() => Suggestions.FixAll(sall.Select(x => (string?)x ?? "")));
                        Send("sugDone", new Rig.HzDone(fxOk, fxMsg, false));
                    }
                    else if (sfix.StartsWith("hz:"))
                    {
                        var parts = sfix.Split(':'); var shz = int.Parse(parts[^1]); var sdev = string.Join(':', parts[1..^1]);
                        Send("sugDone", await Task.Run(() => Rig.SetHz(sdev, shz, r => BeginInvoke(async () =>
                        {
                            try
                            {
                                Send("sugDone", r);
                                if (sGames) Send("games", await Task.Run(GamesPayload));
                                Send("suggest", await Task.Run(() => Suggestions.Run(_tel)));
                            }
                            catch (Exception ex) { UiMessage.Note(ex.Message); }
                        }))));
                    }
                    else if (sfix.StartsWith("tweak:"))
                    {
                        var sb = await Task.Run(() => Tweaks.Apply(new[] { sfix[6..] }));
                        var sr = sb.Results.FirstOrDefault();
                        Send("sugDone", new Rig.HzDone(sb.Ok, sb.Ok ? (sb.NeedsReboot ? "Listo. Se nota después de reiniciar." : "Listo.") : $"No se pudo: {sr?.Error}", false));
                    }
                    else
                    {
                        var (sok, smsg) = await Task.Run(() => Suggestions.Fix(sfix));
                        Send("sugDone", new Rig.HzDone(sok, smsg, false));
                    }
                    if (sGames) Send("games", await Task.Run(GamesPayload));
                    Send("suggest", await Task.Run(() => Suggestions.Run(_tel)));
                    break;
                case "fortniteApply":
                    var fprof = (bool?)msg["profile"] == true; var fmode = (string?)msg["mode"];
                    Send("gameDone", await Task.Run(() => Games.ApplyFortnite(fprof, fmode)));
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "fpsStart":
                case "stutterRun":   // sin permisos va al ayudante (arriba); aquí solo si Vigia ya corre como administrador
                    var fsec = Math.Clamp((int?)msg["seconds"] ?? 180, 30, 1800);
                    if (!_fpsHooked)
                    {
                        _fpsHooked = true;
                        Fps.Changed += st => { try { BeginInvoke(() => Send("fpsState", st)); } catch { } };
                        Fps.Finished += _ => { try { BeginInvoke(async () => await RefreshGamesAsync()); } catch { } };
                    }
                    if (cmd0 == "stutterRun") _ = Fps.RunAsync(fsec, "tirones", TimeSpan.FromMinutes(15));
                    else Fps.Start(fsec, (string?)msg["label"] ?? "");
                    break;
                case "rates":
                    try { Send("rates", await Task.Run(() => Drift.Rates(5, this))); }
                    catch { Send("rates", new Drift.RateReport(5, [])); }
                    break;
                case "drift":
                    try { Send("drift", await Task.Run(() => Drift.Run(10))); }
                    catch { Send("drift", new DriftReport(10, 0, 0, [])); }
                    break;
                case "fpsCancel":
                case "stutterCancel":
                    Fps.Cancel();
                    break;
                case "latencyRun":   // sin permisos va al ayudante; aquí solo si Vigia ya corre como administrador
                    var lsec2 = (int?)msg["seconds"] ?? 60;
                    if (!Latency.Durations.Contains(lsec2)) break;
                    if (!_latHooked)
                    {
                        _latHooked = true;
                        Latency.Changed += st => { try { BeginInvoke(() => Send("latState", st)); } catch { } };
                    }
                    _ = Latency.RunAsync(lsec2, "").ContinueWith(_ => { try { BeginInvoke(async () => await RefreshGamesAsync()); } catch { } }, TaskScheduler.Default);
                    break;
                case "latencyCancel":
                    Latency.Cancel();
                    break;
                case "latencyDelete":
                    var lid = (string?)msg["id"] ?? "";
                    await Task.Run(() => Latency.Delete(lid));
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "fpsDelete":
                    var fid = (string)msg["id"]!;
                    await Task.Run(() => Fps.Delete(fid));
                    Send("games", await Task.Run(GamesPayload));
                    break;
                case "drvList":   // sin red: solo lo instalado
                    Send("drivers", await Task.Run(Drivers.List));
                    break;
                case "drvCheck":   // red al entrar en Drivers (solo pregunta la versión) o con «Comprobar de nuevo»
                    Send("drivers", await Drivers.CheckAsync());
                    break;
                case "drvGet":   // descarga y comprueba la firma; la URL la tiene Vigia, la interfaz manda solo el id
                    var dgid = UiMessage.Str(msg, "id") ?? "";
                    _ = Drivers.DownloadAsync(dgid, pr => { try { BeginInvoke(() => Send("drvProgress", pr)); } catch { } });
                    break;
                case "drvCancel":
                    Drivers.Cancel();
                    break;
                case "drvRestorePoint":   // aquí solo si Vigia ya es administrador; si no, lo hace el ayudante (AdminOps)
                    var drid = UiMessage.Str(msg, "id") ?? "";
                    var drr = await Task.Run(() => Drivers.CreateRestorePoint(drid));
                    if (drr.Ok) Drivers.MarkRestorePoint(drid);
                    Send("drvRp", new { id = drid, ok = drr.Ok, message = drr.Message, off = drr.Off, enabled = drr.Enabled });
                    break;
                case "drvLaunch":   // solo con instalador comprobado y punto de restauración de los últimos 30 min
                    var dlid = UiMessage.Str(msg, "id") ?? "";
                    var dlMode = UiMessage.Str(msg, "mode");   // NVIDIA: «app» (driver y NVIDIA App) o «driver» (solo el driver)
                    var dlBefore = Drivers.List().Items.FirstOrDefault(i => i.Id == dlid)?.Installed;
                    System.Diagnostics.Process? dlProc = null;
                    Send("drvProgress", await Task.Run(() => Drivers.Launch(dlid, out dlProc, dlMode)));
                    if (dlProc is not null)   // sin salir de Vigia: espera a que la instalación acabe de verdad y relee lo instalado (sin red)
                    {
                        var dlProcLocal = dlProc;
                        _ = Task.Run(async () =>
                        {
                            var fin = await Drivers.AfterLaunchAsync(dlid, dlBefore, dlProcLocal,
                                pr => { try { BeginInvoke(() => Send("drvProgress", pr)); } catch { } });
                            try { BeginInvoke(() => Send("drvProgress", fin)); } catch { }
                        });
                    }
                    break;
                case "biosGet":
                    Send("bios", await Task.Run(Bios.GetWithSetup));
                    break;
                case "biosApply":
                    var biosChanges = msg["changes"]?.Deserialize<BiosChange[]>(Program.Json) ?? [];
                    Send("biosSetupDone", await Task.Run(() => BiosSetup.Live.Apply(UiMessage.Str(msg, "token"), biosChanges, (bool?)msg["understood"] == true)));
                    break;
                case "biosUndo":
                    Send("biosSetupDone", await Task.Run(() => BiosSetup.Live.Undo(UiMessage.Str(msg, "backup") ?? "", (bool?)msg["understood"] == true)));
                    break;
                case "biosSupport":   // la URL la arma Vigia con el modelo de la placa; la interfaz no manda ninguna
                    var burl = (await Task.Run(Bios.Get)).Fw.SupportUrl;
                    if (burl is not null) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(burl) { UseShellExecute = true });
                    break;
                case "rebootNow":   // solo desde un botón «Reiniciar» (modo simple o la sugerencia de días sin reiniciar); da 20 s y se puede cancelar
                    // el texto del aviso de Windows lo elige Vigia por una clave fija; la interfaz nunca manda el texto
                    var rwhy = UiMessage.Str(msg, "why") == "bios" ? "Vigia: reinicio para aplicar los cambios de la BIOS" : "Vigia: reinicio para terminar la optimización";
                    Send("rebootState", new { on = Tweaks.Run("shutdown.exe", $"/r /t 20 /c \"{rwhy}\"").exit == 0 });
                    break;
                case "rebootCancel":
                    Tweaks.Run("shutdown.exe", "/a");
                    Send("rebootState", new { on = false });
                    break;
                case "biosReboot":
                    Send("biosDone", await Task.Run(Bios.RebootToFirmware));
                    break;
                case "isoPick":
                    using (var ofd = new OpenFileDialog { Filter = "Imagen de Windows (*.iso)|*.iso", Title = "Elige la ISO oficial de Windows" })
                        if (ofd.ShowDialog(this) == DialogResult.OK)
                        {
                            Send("isoSource", new { path = ofd.FileName, busy = true });
                            // montar la ISO pide administrador: el diálogo es de la ventana, el montaje lo hace el ayudante
                            if (Elevation.IsAdmin) Send("isoSource", await Task.Run(() => IsoBuild.Inspect(ofd.FileName)));
                            else await ViaBrokerAsync("isoInspect", new JsonObject { ["path"] = ofd.FileName });
                        }
                    break;
                case "isoSaveAs":
                    var isrc = (string?)msg["source"] ?? "";
                    using (var sfd = new SaveFileDialog { Filter = "Imagen de Windows (*.iso)|*.iso", Title = "Dónde guardar la ISO limpia", OverwritePrompt = true,
                        FileName = Path.GetFileNameWithoutExtension(isrc) + "-vigia.iso", InitialDirectory = Path.GetDirectoryName(isrc) ?? "" })
                        if (sfd.ShowDialog(this) == DialogResult.OK) Send("isoOutput", new { path = sfd.FileName });
                    break;
                case "isoBuild":
                    var iopt = msg["options"].Deserialize<IsoBuild.Options>(Program.Json)!;
                    string ilast = "";
                    Send("isoDone", await Task.Run(() => IsoBuild.Build(iopt, pr =>
                    {
                        var key = $"{pr.Num}{pr.Step}{(int)(pr.Pct ?? -1)}";
                        if (key == ilast) return; ilast = key;
                        BeginInvoke(() => Send("isoProgress", pr));
                    })));
                    break;
                case "isoCancel":
                case "usbCancel":
                    IsoBuild.Cancel();
                    break;
                case "usbList":
                    Send("usbList", await Task.Run(IsoBuild.UsbList));
                    break;
                case "usbWrite":
                    var uiso = (string?)msg["iso"] ?? ""; var unum = (int?)msg["number"] ?? -1; var userial = (string?)msg["serial"] ?? ""; var ulegacy = (bool?)msg["legacy"] ?? false;
                    var uskip = (bool?)msg["skipChecks"] ?? false; var ulocal = (bool?)msg["localAccount"] ?? false;
                    var uuser = (string?)msg["user"];
                    string ulast = "";
                    Send("usbDone", await Task.Run(() => IsoBuild.ToUsb(uiso, unum, userial, ulegacy, pr =>
                    {
                        var key = $"{pr.Num}{pr.Step}{(int)(pr.Pct ?? -1)}";
                        if (key == ulast) return; ulast = key;
                        BeginInvoke(() => Send("usbProgress", pr));
                    }, uskip, ulocal, uuser)));
                    break;
                case "usbPickIso":
                    using (var ofd = new OpenFileDialog { Filter = "Imagen de Windows (*.iso)|*.iso", Title = "Elige la ISO que vas a pasar al USB" })
                        if (ofd.ShowDialog(this) == DialogResult.OK) Send("usbIso", new { path = ofd.FileName, bytes = new FileInfo(ofd.FileName).Length });
                    break;
                case "isoShow":
                    var ishow = (string?)msg["path"];
                    if (PathGuard.IsoProblem(ishow, mustExist: true) is null)
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Tweaks.Sys("explorer.exe"), $"/select,\"{Path.GetFullPath(ishow!)}\"") { UseShellExecute = false });   // IsoProblem ya rechaza comillas
                    break;
                case "isoGetWindows":
                    await OpenMsDownloadAsync(Tr.Lang(_cfg), (string?)msg["ver"] ?? "11");
                    break;
                case "isoDlCancel":
                    CancelMsDownload();
                    break;
                case "supportGet":
                    Send("support", await Support.GetAsync());
                    break;
                case "pawnAnswer":
                    // respuesta del aviso de Monitor: solo true instala; se recuerda para no volver a preguntar
                    if (msg["yes"] is not System.Text.Json.Nodes.JsonValue yv || yv.GetValueKind() is not (System.Text.Json.JsonValueKind.True or System.Text.Json.JsonValueKind.False)) break;
                    _cfg.PawnConsent = (bool)yv;
                    _cfg.Save();
                    // Compatibilidad con mensajes antiguos: no instalar desde Monitor.
                    break;
                case "openSource":
                    // la fuente de un ajuste: el frontend solo manda el id; la URL sale del catálogo, nunca del mensaje
                    var srcId = UiMessage.Str(msg, "id", 64);
                    var srcUrl = srcId is { Length: > 0 } ? Tweaks.SourceOf(srcId) : null;
                    if (srcUrl is null || !Support.OpenSource(srcUrl)) Send("error", "Ese enlace no está permitido.");
                    break;
                case "openUrl":
                    var link = (string?)msg["url"] ?? "";
                    if (!Support.Open(link == "repo" ? Support.Repo : link)) Send("error", "Ese enlace no está permitido.");
                    break;
                default:
                    // lista cerrada: lo que no está arriba no se hace
                    UiMessage.Note($"comando desconocido de la interfaz: {(string?)msg["cmd"]}");
                    break;
            }
        }
        catch (Exception ex) { Send("error", ex.Message); }
    }
}
