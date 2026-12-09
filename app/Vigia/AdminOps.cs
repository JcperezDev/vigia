using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Vigia;

/// <summary>
/// Lo único que hace Vigia con permisos de administrador. Lista cerrada: cada nombre tiene su función y sus
/// parámetros se comprueban aquí (otra vez, aunque la interfaz ya los haya mirado). Nada de aquí acepta una orden,
/// una ruta de programa, una clave de registro ni un texto para PowerShell que venga de fuera: solo identificadores
/// que luego se buscan en los catálogos, el inventario o la lista que ve el usuario.
///
/// Si Vigia ya corre como administrador (UAC apagado, o abierta así a propósito) se ejecuta en el mismo proceso;
/// si no, en el ayudante (<see cref="Elevation.Broker"/>).
/// </summary>
public static class AdminOps
{
    /// <summary>Necesitan administrador. Ver docs/PRIVILEGES.md para la clasificación completa.</summary>
    public static readonly IReadOnlySet<string> Names = new HashSet<string>(StringComparer.Ordinal)
    {
        "cleanRun", "secEnable", "secScan", "secMit", "netSetDns", "netUndoDns", "netClearDns", "netFix", "netRenew", "optRun", "optAnalyze", "optCancel", "memFree", "memAuto",
        "startupOffAll", "startupRemove", "startupSet", "autoStartRepair",
        "tweaksApply", "tweaksRevert", "undoRetired", "bloatRemove",
        "appsScan", "appsPreview", "appsRun", "appsCancel", "appsRestore",
        "simpleRun", "procClose", "backupRestore", "sugFix", "biosReboot", "biosGet", "biosApply", "biosUndo", "gamePrio",
        "isoBuild", "isoCancel", "usbList", "usbWrite",
        "pawnInstall", "restorePoint", "telemetry", "ping",
        "appsLeftMachine",   // restos de todo el equipo (Archivos de programa, ProgramData, HKLM) de un programa recién desinstalado
        "drvRestorePoint",   // punto de restauración antes de abrir el instalador de un driver (solo ids conocidos)
        "latencyRun", "latencyCancel",   // latencia de drivers: la sesión ETW del núcleo solo se abre con permisos
        "stutterRun", "stutterCancel",   // detector de tirones: la sesión ETW de Present solo se abre con permisos
        "labHold",   // solo VigiaLab: prueba de vida del ayudante (espera sin tocar nada); el ayudante la rechaza fuera
        // lecturas que sin permisos salen incompletas (arranque, TPM, SMART) o no se pueden hacer (montar la ISO)
        "healthScan", "diagRun", "secGet", "isoInspect", "cleanScan",
    };

    /// <summary>
    /// Estas solo van al ayudante si ya está abierto; si no, se hacen aquí sin permisos (lectura, o cancelar algo
    /// que no está corriendo). Así abrir una vista nunca saca el aviso de UAC.
    /// </summary>
    public static readonly IReadOnlySet<string> Soft = new HashSet<string>(StringComparer.Ordinal)
    {
        "appsScan", "appsPreview", "telemetry", "optCancel", "appsCancel", "isoCancel", "memAuto", "undoRetired", "stutterCancel", "latencyCancel",
        "healthScan", "diagRun", "secGet", "cleanScan",
    };

    static readonly Regex IdRx = new(@"^[a-z0-9][a-z0-9\-]{0,63}$", RegexOptions.CultureInvariant);
    static readonly Regex CleanRx = new(@"^[a-z0-9][a-z0-9_\-]{0,63}$", RegexOptions.CultureInvariant);
    static readonly Regex LetterRx = new(@"^[A-Z]:$", RegexOptions.CultureInvariant);
    static readonly Regex HistRx = new(@"^[0-9a-f]{12}$", RegexOptions.CultureInvariant);
    static readonly Regex GameIdRx = new(@"^[0-9A-F]{16}$", RegexOptions.CultureInvariant);
    static readonly Regex BackupRx = new(@"^[0-9a-z\-]{1,80}$", RegexOptions.CultureInvariant);

    // ---------------------------------------------------------------- lectura estricta de parámetros
    static string S(JsonObject m, string k, int max)
    {
        if (m[k] is not JsonValue v || !v.TryGetValue<string>(out var s) || s.Length == 0 || s.Length > max || s.Any(char.IsControl))
            throw new ArgumentException(k);
        return s;
    }
    static string S(JsonObject m, string k, Regex rx) => S(m, k, 200) is var s && rx.IsMatch(s) ? s : throw new ArgumentException(k);
    static bool B(JsonObject m, string k, bool? def = null) =>
        m[k] is JsonValue v && v.TryGetValue<bool>(out var b) ? b : def ?? throw new ArgumentException(k);
    static int I(JsonObject m, string k, int min, int max, int? def = null) =>
        m[k] is JsonValue v && v.TryGetValue<int>(out var i) ? (i >= min && i <= max ? i : throw new ArgumentException(k)) : def ?? throw new ArgumentException(k);
    static List<string> L(JsonObject m, string k, int maxCount, Regex rx)
    {
        if (m[k] is not JsonArray a || a.Count > maxCount) throw new ArgumentException(k);
        return a.Select(x => x is JsonValue v && v.TryGetValue<string>(out var s) && rx.IsMatch(s) ? s : throw new ArgumentException(k)).Distinct().ToList();
    }

    /// <summary>Claves del inventario de apps (se buscan en el inventario; nunca van a PowerShell).</summary>
    internal static List<string> AppKeys(JsonNode? n) =>
        (n as JsonArray ?? []).Select(x => x is JsonValue v && v.TryGetValue<string>(out var s) ? s : null)
            .Where(s => s is { Length: > 0 and <= 300 } && !s.Any(char.IsControl))
            .Select(s => s!).Distinct(StringComparer.OrdinalIgnoreCase).Take(500).ToList();

    internal static PlanRequest AppsRequest(JsonObject msg)
    {
        var mode = (string?)msg["mode"] is { } m && AppPlanner.Modes.Contains(m) ? m : "safe";
        var deprov = new HashSet<string>(AppKeys(msg["deprovision"]), StringComparer.OrdinalIgnoreCase);
        return new PlanRequest(mode, AppKeys(msg["keys"]).Select(k => (k, mode == "advanced" && deprov.Contains(k))).ToList());
    }

    static Telemetry? _tel;
    static readonly object TelGate = new();

    /// <summary>Ejecuta una operación de la lista. <paramref name="emit"/> manda a la interfaz (tipo, contenido).</summary>
    public static async Task Run(string cmd, JsonObject msg, Action<string, object?> emit)
    {
        if (!Names.Contains(cmd)) throw new InvalidOperationException("Esa operación no está permitida.");
        switch (cmd)
        {
            case "biosGet":
                emit("bios", await Task.Run(Bios.GetWithSetup));
                break;
            case "biosApply":
                var changes = msg["changes"]?.Deserialize<BiosChange[]>(Program.Json) ?? [];
                emit("biosSetupDone", await Task.Run(() => BiosSetup.Live.Apply(UiMessage.Str(msg, "token"), changes, B(msg, "understood"))));
                break;
            case "biosUndo":
                emit("biosSetupDone", await Task.Run(() => BiosSetup.Live.Undo(S(msg, "backup", 80), B(msg, "understood"))));
                break;
            case "labHold":
                // Prueba de laboratorio del ciclo de vida del ayudante: una tarea larga que no cambia nada.
                // La comprobación va aquí, en el proceso elevado: fuera de la VM de pruebas no hace nada.
                if (!LabGuard.Allowed) throw new InvalidOperationException(LabGuard.Refusal);
                {
                    var secs = I(msg, "seconds", 30, 1200);
                    var t0 = DateTime.UtcNow;
                    for (var done = 0; done < secs; done += 30)
                    {
                        emit("labHold", new { pid = Environment.ProcessId, elevated = Elevation.IsAdmin, elapsed = (int)(DateTime.UtcNow - t0).TotalSeconds });
                        await Task.Delay(TimeSpan.FromSeconds(Math.Min(30, secs - done)));
                    }
                    emit("labHold", new { pid = Environment.ProcessId, elevated = Elevation.IsAdmin, elapsed = (int)(DateTime.UtcNow - t0).TotalSeconds, done = true });
                }
                break;
            case "ping":
                emit("pong", new { elevated = Elevation.IsAdmin, broker = Elevation.InBroker, pid = Environment.ProcessId });
                break;
            case "telemetry":
                Telemetry t;
                lock (TelGate) t = _tel ??= new Telemetry();
                emit("telemetry", await Task.Run(t.Read));
                break;
            case "healthScan":
                Telemetry ht;
                lock (TelGate) ht = _tel ??= new Telemetry();
                emit("healthScan", await Task.Run(() => Health.Scan(ht)));
                break;
            case "cleanScan":
                emit("cleanScan", await Task.Run(Cleanup.Scan));
                break;
            case "diagRun":
                emit("diagRun", await Task.Run(() => Diagnostics.Run(7)));
                break;
            case "secGet":
                emit("sec", await Task.Run(Security.Status));
                emit("secPos", await Task.Run(Security.Posture));
                break;
            case "isoInspect":
                // solo se monta (de solo lectura) un .iso local que el usuario eligió en el diálogo; nunca se ejecuta nada de dentro
                var ipath = S(msg, "path", 1024);
                if (PathGuard.IsoProblem(ipath, mustExist: true) is { } ie0) throw new InvalidOperationException(ie0);
                emit("isoSource", await Task.Run(() => IsoBuild.Inspect(ipath)));
                break;
            case "appsLeftMachine":
                // la ventana dice qué programa acaba de desinstalarse (ya no está en el registro). Aquí se vuelve a mirar que no
                // siga instalado y valen los mismos límites: carpetas con su nombre en Archivos de programa/ProgramData, nada de
                // otro programa ni abierto, nada de Windows ni Microsoft, carpetas a la Papelera y registro con copia.
                var lkey = S(msg, "key", 300); var lname = S(msg, "name", 200);
                var lpub = (string?)msg["publisher"] is { Length: > 0 and <= 200 } lp ? lp : null;
                var lloc = (string?)msg["location"] is { Length: > 0 and <= 400 } ll ? ll : null;
                if (lname.Trim().Length < 3) throw new ArgumentException("name");
                var lbefore = new Win32App(lkey, lname, lpub, null, "machine", "", null, false, lloc, 0);
                var (lms, lmd) = await Task.Run(() => Leftovers.AfterUninstallMachine(lbefore, Win32Reader.Read()));
                emit("appsLeftMachine", new { scan = lms, done = lmd });
                break;
            case "cleanRun":
                var cids = L(msg, "ids", 60, CleanRx);
                emit("cleanRun", await Task.Run(() => Cleanup.Run(cids)));
                break;
            case "secEnable":
                emit("secDone", await Task.Run(() => Security.Enable(p => emit("secProgress", p))));
                break;
            case "netSetDns" or "netUndoDns" or "netClearDns" or "netFix" or "netRenew":
                var nc = cmd; var nid = (string?)msg["id"] ?? "";
                emit("netDone", await Task.Run(() => nc == "netSetDns" ? Net.SetDns(nid) : nc == "netUndoDns" ? Net.UndoDns() : nc == "netClearDns" ? Net.ClearDns() : nc == "netRenew" ? Net.RenewIp() : Net.Fix(nid)));
                emit("netInfo", await Task.Run(Net.Read));
                break;
            case "secMit":
                emit("secDone", await Task.Run(Security.RestoreMitigations));
                emit("secPos", await Task.Run(Security.Posture));
                break;
            case "secScan":
                emit("secDone", await Task.Run(() => Security.UpdateAndScan(p => emit("secProgress", p))));
                break;
            case "optRun":
                var letter = S(msg, "letter", LetterRx);
                var ores = await Task.Run(() => Optimize.RunAsync(letter, p => emit("optProgress", p)));
                emit("optDone", ores);
                emit("optStatus", await Task.Run(() => Optimize.Status(ores.Ok, letter)));
                break;
            case "optAnalyze":
                emit("optStatus", await Task.Run(() => Optimize.Status(true)));
                break;
            case "optCancel": Optimize.Cancel(); break;
            case "stutterRun":
                {
                    // espera el juego como mucho 15 min y mide; el pedido dura lo que dura la partida, así el ayudante no se cierra a mitad
                    var secs = I(msg, "seconds", 60, 1800);
                    void OnState(Fps.WatchState st) => emit("fpsState", st);
                    Fps.Changed += OnState;
                    try { var r = await Fps.RunAsync(secs, "tirones", TimeSpan.FromMinutes(15)); emit("_fpsFinished", new { ok = r is not null }); }
                    finally { Fps.Changed -= OnState; }
                }
                break;
            case "stutterCancel": Fps.Cancel(); break;
            case "latencyRun":
                {
                    var lsec = I(msg, "seconds", 30, 120);
                    if (!Latency.Durations.Contains(lsec)) throw new ArgumentException("seconds");
                    void OnLat(Latency.State st) => emit("latState", st);
                    Latency.Changed += OnLat;
                    try { var r = await Latency.RunAsync(lsec, ""); emit("_latFinished", new { ok = r is not null }); }
                    finally { Latency.Changed -= OnLat; }
                }
                break;
            case "latencyCancel": Latency.Cancel(); break;
            case "memFree":
                // mismas opciones que la interfaz; lo que no venga, la opción segura
                var mo = msg["opts"] is JsonObject oo
                    ? new MemOptions(B(oo, "workingSets", false), B(oo, "modified", false), B(oo, "standby", true), B(oo, "standbyLowOnly", true), B(oo, "fileCache", false), B(oo, "combine", false))
                    : MemOptions.Safe;
                emit("memFreed", await Task.Run(() => Memory.Free(mo)));
                break;
            case "memAuto":
                var ms = new Settings { MemAuto = B(msg, "on"), MemAutoThreshold = I(msg, "threshold", 50, 98), MemAutoIntervalMin = I(msg, "interval", 1, 120) };
                if (await Task.Run(() => Memory.AutoTick(ms)) is { } freed) emit("memFreed", freed);
                break;
            case "startupOffAll":
                emit("startupAll", await Task.Run(Startup.OffAll));
                break;
            case "startupRemove":
                var rid = S(msg, "id", 1024);
                emit("startupDone", await Task.Run(() => Startup.Known(rid) ? Startup.Remove(rid) : new StartDone(rid, false, "ese elemento ya no está en la lista de inicio.")));
                break;
            case "startupSet":
                var sid = S(msg, "id", 1024); var son = B(msg, "on");
                emit("startupDone", await Task.Run(() => Startup.Known(sid) ? Startup.Set(sid, son) : new StartDone(sid, false, "ese elemento ya no está en la lista de inicio.")));
                break;
            case "autoStartRepair":
                emit("autoStartRepaired", await Task.Run(AutoStart.Repair));
                break;
            case "tweaksApply":
            case "tweaksRevert":
                var tids = L(msg, "ids", 300, IdRx);
                emit("tweaksDone", await Task.Run(() => cmd == "tweaksApply" ? Tweaks.Apply(tids, safeBatch: B(msg, "safeBatch", false), progress: p => emit("tweaksProgress", p)) : Tweaks.Revert(tids, progress: p => emit("tweaksProgress", p))));
                break;
            case "undoRetired":
                await Task.Run(Tweaks.UndoRetired);
                break;
            case "bloatRemove":
                var bids = AppKeys(msg["ids"]);
                emit("bloatDone", await Task.Run(() => Debloat.Remove(bids)));
                break;
            case "appsScan":
                var force = B(msg, "force", false);
                emit("apps", await Task.Run(() => Debloat.View(force)));
                break;
            case "appsPreview":
                var preq = AppsRequest(msg);
                emit("appsPlan", await Task.Run(() => Debloat.Preview(preq)));
                break;
            case "appsRun":
                var areq = AppsRequest(msg);
                var atok = S(msg, "token", 64);
                if (areq.Items.Any(i => i.Deprovision) || areq.Mode != "safe")
                    await Task.Run(() => RestorePoint.Create("Vigia: antes de quitar apps"));
                emit("appsDone", await Task.Run(() => Debloat.Run(areq, atok, st => emit("appsStep", st))));
                emit("apps", await Task.Run(() => Debloat.View(force: true)));
                break;
            case "appsCancel": Debloat.Cancel(); break;
            case "appsRestore":
                var hid = S(msg, "id", HistRx);
                var (rok, rmsg) = await Task.Run(() => Debloat.Restore(hid));
                emit("appsRestored", new { ok = rok, message = rmsg });
                emit("apps", await Task.Run(() => Debloat.View(force: true)));
                break;
            case "simpleRun":
                var ans = msg["answers"].Deserialize<Simple.Answers>(Program.Json) ?? throw new ArgumentException("answers");
                emit("simpleDone", await Task.Run(() => Simple.Run(Simple.Build(ans), st => emit("simpleStep", st), on => emit("_memAuto", new { on }))));
                break;
            case "procClose":
                var exe = S(msg, "exe", 260);
                // en el ayudante no hay lista vista todavía: se mira ahora y se cierra solo si sale como cerrable
                if (Elevation.InBroker) await Task.Run(Procs.Sample);
                emit("procDone", await Task.Run(() => Procs.Close(exe)));
                break;
            case "backupRestore":
                var bkid = S(msg, "id", BackupRx);
                emit("backupDone", await Task.Run(() => Backups.Restore(bkid)));
                break;
            case "sugFix":
                if (msg["fixes"] is JsonArray fall)
                {
                    var fl = fall.Select(x => x is JsonValue v && v.TryGetValue<string>(out var fs) ? fs : "").Where(f => f.Length is > 0 and <= 80).Take(40).ToList();
                    var (aok, amsg) = await Task.Run(() => Suggestions.FixAll(fl));
                    emit("sugDone", new Rig.HzDone(aok, amsg, false));
                    break;
                }
                var fix = S(msg, "fix", 200);
                if (fix.StartsWith("tweak:"))
                {
                    var tid = fix[6..];
                    if (!IdRx.IsMatch(tid)) throw new ArgumentException("fix");
                    var sb = await Task.Run(() => Tweaks.Apply(new[] { tid }));
                    var sr = sb.Results.FirstOrDefault();
                    emit("sugDone", new Rig.HzDone(sb.Ok, sb.Ok ? (sb.NeedsReboot ? "Listo. Se nota después de reiniciar." : "Listo.") : $"No se pudo: {sr?.Error}", false));
                }
                else
                {
                    var (sok, smsg) = await Task.Run(() => Suggestions.Fix(fix));
                    emit("sugDone", new Rig.HzDone(sok, smsg, false));
                }
                break;
            case "biosReboot":
                emit("biosDone", await Task.Run(Bios.RebootToFirmware));
                break;
            case "gamePrio":   // «Tus juegos»: prioridad alta por id de la lista (nunca una ruta ni un nombre de .exe)
                var gpid = S(msg, "id", GameIdRx); var gpon = msg["on"] is JsonValue gv && gv.TryGetValue<bool>(out var gb) ? gb : throw new ArgumentException("on");
                var gpr = await Task.Run(() => GameLibrary.SetPrio(gpid, gpon));
                emit("gameDone", new { ok = gpr.Ok, message = gpr.Message, lib = true, refresh = true });
                break;
            case "isoBuild":
                var iopt = msg["options"].Deserialize<IsoBuild.Options>(Program.Json) ?? throw new ArgumentException("options");
                if (PathGuard.IsoProblem(iopt.Source, mustExist: true) is { } ie1) throw new InvalidOperationException(ie1);
                if (PathGuard.IsoProblem(iopt.Output, mustExist: false) is { } ie2) throw new InvalidOperationException(ie2);
                string ilast = "";
                emit("isoDone", await Task.Run(() => IsoBuild.Build(iopt, pr =>
                {
                    var key = $"{pr.Num}{pr.Step}{(int)(pr.Pct ?? -1)}";
                    if (key == ilast) return; ilast = key;
                    emit("isoProgress", pr);
                })));
                break;
            case "isoCancel": IsoBuild.Cancel(); break;
            case "usbList":
                emit("usbList", await Task.Run(IsoBuild.UsbList));
                break;
            case "usbWrite":
                var uiso = S(msg, "iso", 1024); var unum = I(msg, "number", 0, 128); var userial = S(msg, "serial", 200); var ulegacy = B(msg, "legacy", false);
                var uskip = B(msg, "skipChecks", false); var ulocal = B(msg, "localAccount", false); string? uuser = msg["user"] is null ? null : S(msg, "user", 40);
                if (PathGuard.IsoProblem(uiso, mustExist: true) is { } ue) throw new InvalidOperationException(ue);
                string ulast = "";
                emit("usbDone", await Task.Run(() => IsoBuild.ToUsb(uiso, unum, userial, ulegacy, pr =>
                {
                    var key = $"{pr.Num}{pr.Step}{(int)(pr.Pct ?? -1)}";
                    if (key == ulast) return; ulast = key;
                    emit("usbProgress", pr);
                }, uskip, ulocal, uuser)));
                break;
            // La captura de FPS no tiene botón desde 0.20.11; queda fuera del ayudante (prueba: Vigia --fps-probe).
            case "pawnInstall":
                string? perr = null;
                var pok = await Task.Run(() => Pawn.InstallIfMissing(out perr, asked: true));
                emit("_pawn", new { ok = pok || Pawn.Installed(), error = perr });
                break;
            case "drvRestorePoint":
                var drid = S(msg, "id", IdRx);
                var drr = await Task.Run(() => Drivers.CreateRestorePoint(drid));
                emit("drvRp", new { id = drid, ok = drr.Ok, message = drr.Message, off = drr.Off, enabled = drr.Enabled });
                break;
            case "restorePoint":
                emit("toolDone", await Task.Run(() => Toolbox.Open("restorepoint")));
                break;
        }
    }

    /// <summary>Lo que se le dice a la interfaz si la operación no llegó a hacerse (sin permiso, ayudante caído…),
    /// con la forma que espera cada pantalla para no quedarse «trabajando» para siempre.</summary>
    public static (string Type, object Payload)? Failed(string cmd, JsonObject msg, string message) => cmd switch
    {
        "tweaksApply" or "tweaksRevert" => ("tweaksDone", new TweakBatch(false, null, [new TweakResult("—", false, "error", message)], false)),
        "simpleRun" => ("simpleDone", new Simple.Report(false, 0, 0, 1, 0, 0, 0, false, [message])),
        "appsRun" => ("appsDone", new ExecResult(false, null, [], 0, 0, 0, 0, true, message)),
        "appsRestore" => ("appsRestored", new { ok = false, message }),
        "bloatRemove" => ("bloatDone", new[] { new { id = "—", ok = false, error = message } }),
        "cleanRun" => ("cleanRun", new CleanResult(0, 0, 0)),
        "startupSet" or "startupRemove" => ("startupDone", new StartDone("", false, message)),
        "startupOffAll" => ("startupAll", new Startup.AllDone(0, 0, [], [message])),
        "backupRestore" => ("backupDone", new BackupDone((string?)msg["id"] ?? "", false, message, [])),
        "netSetDns" or "netUndoDns" or "netClearDns" or "netFix" or "netRenew" => ("netDone", new Net.Done(false, message)),
        "secEnable" or "secScan" or "secMit" => ("secDone", new Security.Done(false, message, false)),
        "stutterRun" => ("fpsState", new Fps.WatchState(false, "error", null, 0, 0, message)),
        "latencyRun" => ("latState", new Latency.State(false, "error", 0, 0, message)),
        "optRun" => ("optDone", new OptResult((string?)msg["letter"] ?? "", false, -1, 0, message)),
        "procClose" => ("procDone", new Procs.Done(false, message)),
        "sugFix" => ("sugDone", new Rig.HzDone(false, message, false)),
        "biosReboot" => ("biosDone", new { ok = false, message }),
        // sin ayudante (UAC cancelado, se cerró…): la lectura sin permisos y el motivo; la pantalla no se queda «escaneando»
        "biosGet" => ("bios", Bios.Get() with { Setup = BiosSetup.Unavailable("No se pudieron leer tus ajustes de BIOS: " + message) }),
        "gamePrio" => ("gameDone", new { ok = false, message, lib = true, refresh = true }),
        "isoInspect" => ("isoSource", new IsoBuild.Source((string?)msg["path"] ?? "", 0, [], message)),
        "isoBuild" => ("isoDone", new IsoBuild.Done(false, message, null, 0, 0)),
        "usbWrite" => ("usbDone", new IsoBuild.UsbDone(false, message, null, 0)),
        "usbList" => ("usbList", new { error = message }),   // la página de ISO enseña el motivo (antes: lista vacía sin explicación)
        "drvRestorePoint" => ("drvRp", new { id = (string?)msg["id"], ok = false, message, off = false }),
        "restorePoint" => ("toolDone", new ToolDone("restorepoint", false, message)),
        "pawnInstall" => ("pawnState", new { ok = false, waiting = false, error = message }),
        _ => null,
    };

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(!Names.Contains("powershell") && !Names.Contains("run") && !Names.Contains("exec") && !Names.Contains("openUrl"), "ninguna operación genérica de ejecutar");
        Check(Names.Contains("netRenew") && !Soft.Contains("netRenew") && !Names.Contains("netFlush"), "red: renovar la IP pide permisos; vaciar la caché de DNS no");
        Check(Soft.All(Names.Contains), "las suaves también están en la lista cerrada");
        Check(!Names.Contains("fpsStart") && !Names.Contains("fpsCancel"), "la captura de FPS (sin botón) no pasa por el ayudante");
        Check(Names.Contains("stutterRun") && !Soft.Contains("stutterRun") && Soft.Contains("stutterCancel"), "tirones: medir pide el ayudante; cancelar no pide UAC");
        Check(Err("stutterRun", "{\"seconds\":5}") == nameof(ArgumentException), "tirones: duración fuera de rango rechazada");
        Check(Names.Contains("latencyRun") && !Soft.Contains("latencyRun") && Soft.Contains("latencyCancel"), "latencia: medir pide el ayudante; cancelar no pide UAC");
        Check(Err("latencyRun", "{\"seconds\":45}") == nameof(ArgumentException) && Err("latencyRun", "{\"seconds\":600}") == nameof(ArgumentException), "latencia: duración fuera de la lista rechazada");
        Check(Err("fpsStart", "{\"seconds\":60}") == nameof(InvalidOperationException), "fpsStart por la tubería: rechazado");
        string? Err(string cmd, string json)
        {
            try { Run(cmd, JsonNode.Parse(json)!.AsObject(), (_, _) => { }).GetAwaiter().GetResult(); return null; }
            catch (Exception e) { return e.GetType().Name; }
        }
        Check(Err("cmd.exe /c calc", "{}") == nameof(InvalidOperationException), "un comando fuera de la lista se rechaza");
        Check(Err("tweaksApply", "{\"ids\":[\"x; rm -rf\"]}") == nameof(ArgumentException), "ajuste con id raro: rechazado antes de tocar nada");
        Check(Err("tweaksApply", "{\"ids\":\"todo\"}") == nameof(ArgumentException), "ajustes: la lista tiene que ser una lista");
        Check(Err("optRun", "{\"letter\":\"C:\\\\Windows\"}") == nameof(ArgumentException), "optimizar: solo una letra de unidad");
        Check(Err("backupRestore", "{\"id\":\"..\\\\..\\\\x\"}") == nameof(ArgumentException), "copias: el id no puede ser una ruta");
        Check(Err("appsRestore", "{\"id\":\"zz\"}") == nameof(ArgumentException), "apps: el id del historial tiene forma fija");
        Check(Err("startupSet", "{\"id\":\"a\\u0000b\",\"on\":true}") == nameof(ArgumentException), "inicio: sin caracteres de control");
        Check(Err("memAuto", "{\"on\":true,\"threshold\":5,\"interval\":1}") == nameof(ArgumentException), "memoria automática: umbral fuera de rango");
        Check(Err("usbWrite", "{\"iso\":\"C:\\\\Windows\\\\System32\\\\config\\\\SAM\",\"number\":1,\"serial\":\"x\"}") == nameof(InvalidOperationException), "USB: solo desde un archivo .iso");
        Check(Err("usbWrite", "{\"iso\":\"C:\\\\Windows\\\\System32\\\\config\\\\SAM\",\"number\":1,\"serial\":\"x\",\"user\":null}") == nameof(InvalidOperationException)
              && Err("usbWrite", "{\"iso\":\"C:\\\\x.iso\",\"number\":1,\"serial\":\"x\",\"user\":\"" + new string('a', 41) + "\"}") == nameof(ArgumentException), "USB: el nombre de la cuenta es opcional y se rechaza si es demasiado largo");
        Check(Err("isoBuild", "{\"options\":{\"source\":\"C:\\\\no\\\\existe.iso\",\"output\":\"C:\\\\Windows\\\\x.iso\",\"index\":1,\"apps\":[],\"noAds\":false,\"localAccount\":false,\"skipChecks\":false}}") == nameof(InvalidOperationException),
            "ISO: no se escribe dentro de Windows ni se lee algo que no existe");
        Check(Err("ping", "{}") is null, "ping responde");
        Check(Err("isoInspect", "{\"path\":\"C:\\\\Windows\\\\System32\\\\config\\\\SAM\"}") == nameof(InvalidOperationException)
            && Err("isoInspect", "{\"path\":\"\\\\\\\\servidor\\\\x.iso\"}") == nameof(InvalidOperationException), "ISO: solo se monta un .iso local elegido por el usuario");
        Check(Failed("isoInspect", JsonNode.Parse("{\"path\":\"C:\\\\a.iso\"}")!.AsObject(), "x") is { Type: "isoSource" }, "ISO: si no se pudo abrir, la pantalla deja de esperar");
        Check(Failed("tweaksApply", new JsonObject(), "x") is { Type: "tweaksDone" } && Failed("appsRun", new JsonObject(), "x") is { Type: "appsDone" }, "si no se pudo, la pantalla recibe su «terminado»");
        return string.Join(Environment.NewLine, log);
    }
}

/// <summary>Rutas que el ayudante acepta para la ISO y el USB: archivos .iso fuera de las carpetas del sistema y de otros usuarios, sin enlaces.</summary>
public static class PathGuard
{
    static IEnumerable<string> Forbidden()
    {
        foreach (var f in new[] { Environment.SpecialFolder.Windows, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.CommonApplicationData })
            if (Environment.GetFolderPath(f) is { Length: > 0 } p) yield return p.TrimEnd('\\') + '\\';
    }

    /// <summary>null si vale; si no, el motivo para el usuario.</summary>
    public static string? IsoProblem(string? path, bool mustExist)
    {
        if (string.IsNullOrWhiteSpace(path) || path.Length > 1024 || path.Any(char.IsControl)) return "Ruta no válida.";
        string full;
        try { full = Path.GetFullPath(path); } catch { return "Ruta no válida."; }
        if (!Path.IsPathFullyQualified(path) || full.StartsWith(@"\\", StringComparison.Ordinal) || path.Contains('"') || full.IndexOf(':', 2) >= 0) return "Usa una ruta local completa (C:\\…).";
        if (!full.EndsWith(".iso", StringComparison.OrdinalIgnoreCase)) return "Solo archivos .iso.";
        if (Forbidden().Any(f => full.StartsWith(f, StringComparison.OrdinalIgnoreCase))) return "Esa carpeta es de Windows o de programas; elige otra.";
        // dentro de C:\Users solo la carpeta de tu cuenta
        var users = Path.GetDirectoryName(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
        var mine = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile).TrimEnd('\\') + '\\';
        if (users is { Length: > 0 } && full.StartsWith(users.TrimEnd('\\') + '\\', StringComparison.OrdinalIgnoreCase) && !full.StartsWith(mine, StringComparison.OrdinalIgnoreCase))
            return "Esa carpeta es de otra cuenta.";
        if (mustExist && !File.Exists(full)) return "Ese archivo no existe.";
        try
        {
            // ni el archivo ni ninguna carpeta del camino puede ser un enlace
            for (var d = new DirectoryInfo(Path.GetDirectoryName(full)!); d is not null; d = d.Parent)
                if (d.Exists && (d.Attributes & FileAttributes.ReparsePoint) != 0) return "Esa carpeta es un enlace a otro sitio; elige una carpeta normal.";
            if (File.Exists(full) && (File.GetAttributes(full) & FileAttributes.ReparsePoint) != 0) return "Ese archivo es un enlace; elige el archivo de verdad.";
        }
        catch { return "No pude revisar esa carpeta."; }
        return null;
    }
}
