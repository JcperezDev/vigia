using System.Diagnostics;
using System.Management;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Vigia;

public record TweakView(string Id, string Group, string Title, string Detail, string Risk, string Source, bool Reboot,
    bool Tested, string State, bool HasBackup, string? Blocked, string Status = "optional", string? Note = null, string? Ask = null, bool Own = false, bool BatchEligible = false);
public record TweakResult(string Id, bool Ok, string State, string? Error);
public record TweakProgress(string Id, string Phase, int Completed, int Total);
public record TweakBatch(bool Ok, string? RestorePoint, TweakResult[] Results, bool NeedsReboot);

/// <summary>
/// Motor de ajustes reversibles. El catálogo vive en tweaks.json (datos, no código). Antes de cambiar nada guarda el valor
/// original de cada clave, servicio o tarea en %LOCALAPPDATA%\Vigia\tweaks-backup.json; Revertir restaura ese valor exacto.
/// </summary>
public static class Tweaks
{
    static readonly object Gate = new();
    static string BackupPath => Path.Combine(Settings.Dir, "tweaks-backup.json");
    static string LogPath => Path.Combine(Settings.Dir, "tweaks.log");

    /// <summary>Los ajustes sin probar en la VM solo se pueden aplicar en modo laboratorio.</summary>
    public static bool Lab => Environment.GetEnvironmentVariable("VIGIA_LAB") == "1" || File.Exists(Path.Combine(Settings.Dir, "lab.flag"));

    // ---------- catálogo ----------
    sealed record Def(string Id, string Group, string Title, string Detail, string Risk, string Source, bool Reboot, bool Tested, JsonArray Ops, bool Retired = false, string Status = "optional", string? Needs = null,
        string? Ask = null, int MinBuild = 0, string? Editions = null, bool Policy = false, JsonArray? Alt = null, string[]? Protect = null, bool AutoUndo = true);
    // autoUndo=false: retirado solo de la oferta; conserva iconos, copias y restauración manual, sin saneamiento al arrancar.
    // alt: otras formas de tener el ajuste puesto (p. ej. el interruptor de Configuración que equivale a la directiva).
    // Cada elemento es una lista de operaciones que tienen que cumplirse todas; solo se leen, Vigia nunca las escribe.
    // ask: lo que cambia para la persona; se enseña antes de aplicar y deja el ajuste fuera de «Aplicar todo» y del modo simple.
    // minBuild / editions ("pro" = Pro, Enterprise y Education, como en la tabla de Microsoft) / policy (es una directiva:
    // si la pone la organización u otro programa, no se pisa). Los tres los comprueba el motor, no solo la interfaz.
    /// <summary>Estados de la revisión del catálogo. «experimental» solo se aplica a mano desde Ajustes; nunca en el modo simple.</summary>
    internal static readonly string[] Statuses = ["recommended", "optional", "experimental", "deprecated", "unsupported"];

    static List<Def>? _all;
    internal static Func<List<JsonObject>>? CatalogOverride;   // para --selftest

    /// <summary>La fuente oficial de un ajuste activo o retirado (o null si no tiene).</summary>
    public static string? SourceOf(string id) { try { return All().FirstOrDefault(d => d.Id == id)?.Source is { Length: > 0 } s ? s : null; } catch { return null; } }

    /// <summary>Estado de revisión de un ajuste (recommended, optional, experimental…); null si no existe.</summary>
    public static string? StatusOf(string id) { try { return All().FirstOrDefault(d => d.Id == id)?.Status; } catch { return null; } }

    /// <summary>El título de un ajuste, como sale en Ajustes.</summary>
    public static string? TitleOf(string id) { try { return All().FirstOrDefault(d => d.Id == id)?.Title; } catch { return null; } }

    /// <summary>Los ajustes que se ofrecen. Los retirados (los que tenían riesgo) ya no salen ni se pueden aplicar.</summary>
    static List<Def> Catalog() => All().Where(d => !d.Retired).ToList();

    /// <summary>Todos, retirados incluidos: hacen falta para devolver a su valor original lo que Vigia puso en versiones anteriores.</summary>
    static List<Def> All()
    {
        if (CatalogOverride is not null) return CatalogOverride().Select(ToDef).ToList();
        if (_all is not null) return _all;
        // el catálogo va dentro del ejecutable: un tweaks.json suelto junto al .exe no se lee (lo podría cambiar código sin privilegios)
        using var res = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json") ?? throw new InvalidOperationException("Falta el catálogo de ajustes dentro de Vigia.");
        var root = JsonNode.Parse(res)!.AsArray();
        return _all = root.Select(n => ToDef(n!.AsObject())).ToList();
    }

    static Def ToDef(JsonObject o) => new((string)o["id"]!, (string)o["group"]!, (string)o["title"]!, (string)o["detail"]!,
        (string?)o["risk"] ?? "bajo", (string?)o["source"] ?? "", (bool?)o["reboot"] ?? false, (bool?)o["tested"] ?? false, o["ops"]!.AsArray(),
        (bool?)o["retired"] ?? false, (string?)o["status"] ?? "optional", (string?)o["needs"],
        (string?)o["ask"], (int?)o["minBuild"] ?? 0, (string?)o["editions"], (bool?)o["policy"] ?? false, o["alt"]?.AsArray(),
        o["protect"]?.AsArray().Select(x => (string)x!).ToArray(), (bool?)o["autoUndo"] ?? true);

    /// <summary>
    /// Deshace los ajustes retirados que Vigia aplicó antes (solo esos: los que tienen copia del valor original).
    /// Hace copia de seguridad antes, como cualquier «Revertir». Si no hay nada que deshacer, no toca nada.
    /// </summary>
    /// <summary>¿Hay ajustes retirados que deshacer? (solo lectura: mira la copia de valores originales).</summary>
    public static bool RetiredPending()
    {
        try { lock (Gate) { var bk = LoadBackup(); return All().Any(d => d.Retired && d.AutoUndo && bk.ContainsKey(d.Id)); } }
        catch { return false; }
    }

    public static TweakBatch? UndoRetired()
    {
        string[] ids;
        lock (Gate) { var bk = LoadBackup(); ids = All().Where(d => d.Retired && d.AutoUndo && bk.ContainsKey(d.Id)).Select(d => d.Id).ToArray(); }
        if (ids.Length == 0) return null;
        var r = Revert(ids);
        Log($"retirados deshechos: {string.Join(", ", ids)} -> {(r.Ok ? "ok" : "con errores")}");
        return r;
    }

    public static List<TweakView> List()
    {
        lock (Gate)
        {
            var bk = LoadBackup();
            return Catalog().Select(d =>
            {
                var (st, own) = Eval(d);
                return new TweakView(d.Id, d.Group, d.Title, d.Detail, d.Risk, d.Source, d.Reboot, d.Tested,
                    st, ValidBackup(d, bk), BlockedReason(d, bk), d.Status, own ? OwnNote : NoteOf(d), d.Ask, own, SafeForBatch(d));
            }).ToList();
        }
    }

    // ---------- estado ----------
    // applied | partial | off | na
    internal const string OwnNote = "Ya lo tenías puesto por tu cuenta (desde la configuración de Windows u otro programa): Vigia no tiene que cambiar nada.";

    static string StateOf(Def d) => Eval(d).State;

    /// <summary>Estado del ajuste y si está puesto de otra forma equivalente (alt) que no es la que escribe Vigia.</summary>
    static (string State, bool Own) Eval(Def d)
    {
        var st = Direct(d);
        if (st is "applied" or "na" || d.Alt is null) return (st, false);
        foreach (var set in d.Alt)
        {
            var ops = set!.AsArray().Select(x => x!.AsObject()).ToList();
            if (ops.Count > 0 && ops.All(op => Matches(op) == true)) return ("applied", true);
        }
        return (st, false);
    }

    static string Direct(Def d)
    {
        if (d.Needs == "multi-gpu" && CatalogOverride is null && Gpus().Count < 2) return "na";   // con una sola GPU no hay a cuál cambiar
        // sin hipervisor arrancado no hay nada que apagar; si ya lo apagamos nosotros sí se ofrece, para poder deshacerlo
        if (d.Needs == "hyperv" && CatalogOverride is null && !Hyperv.Presente() && Hyperv.Launch() != "off") return "na";
        int match = 0, total = 0;
        foreach (var op in d.Ops.Select(x => x!.AsObject()))
        {
            if ((bool?)op["post"] == true) continue;
            var m = Matches(op);
            if (m is null) continue;   // no aplica en este equipo (p. ej. servicio inexistente)
            total++; if (m == true) match++;
        }
        return total == 0 ? "na" : match == total ? "applied" : match == 0 ? "off" : "partial";
    }

    // ---------- datos reales del equipo para los avisos ----------
    static List<string>? _gpus;
    /// <summary>Tarjetas gráficas físicas (PCI): deja fuera adaptadores virtuales de escritorio remoto o pantallas virtuales.</summary>
    internal static List<string> Gpus()
    {
        if (_gpus is not null) return _gpus;
        var l = new List<string>();
        try
        {
            using var q = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_VideoController");
            foreach (ManagementObject v in q.Get())
                if (((string?)v["PNPDeviceID"] ?? "").StartsWith(@"PCI\", StringComparison.OrdinalIgnoreCase)) l.Add((string?)v["Name"] ?? "?");
        }
        catch { }
        return _gpus = l;
    }

    /// <summary>Lo que hay que saber de un ajuste en ESTE equipo, leído del sistema (no supuesto).</summary>
    static string? NoteOf(Def d)
    {
        try
        {
            switch (d.Id)
            {
                case "smb1-off":
                    // InstallState: 1 = instalada, 2 = quitada, 3 = no existe en esta versión
                    using (var q = new ManagementObjectSearcher("SELECT InstallState FROM Win32_OptionalFeature WHERE Name='SMB1Protocol'"))
                    {
                        var st = q.Get().Cast<ManagementObject>().Select(o => Convert.ToInt32(o["InstallState"])).FirstOrDefault();
                        return st == 1
                            ? "El componente SMB1 sigue instalado en Windows (cliente incluido). Este ajuste solo apaga el servidor; para quitarlo del todo, desinstala «Compatibilidad con SMB 1.0/CIFS» en Características de Windows."
                            : "El componente SMB1 no está instalado en este Windows: el cliente ya no existe. Este ajuste apaga además el servidor por si alguien lo vuelve a poner.";
                    }
                case "telemetry-off":
                    var ed = Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "EditionID", null) as string ?? "";
                    return ed.StartsWith("Enterprise", StringComparison.OrdinalIgnoreCase) || ed.StartsWith("Education", StringComparison.OrdinalIgnoreCase) || ed.StartsWith("IoTEnterprise", StringComparison.OrdinalIgnoreCase)
                        ? $"Tu Windows es {ed}: aquí el nivel 0 (seguridad) sí se respeta."
                        : $"Tu Windows es {(ed.Length > 0 ? ed : "Home/Pro")}: el mínimo que acepta es «datos obligatorios», no cero.";
                case "netbios-off":
                    return RegRead(@"HKLM\SYSTEM\CurrentControlSet\Services\NetBT", "Start").value is int nst && nst == 4
                        ? "El servicio NetBIOS de este PC ya está desactivado (lo hizo otro programa o tu administrador): no hay nada más que apagar."
                        : null;
                case "gpu-high":
                    var g = Gpus();
                    return g.Count < 2 ? $"Este PC tiene una sola tarjeta gráfica{(g.Count == 1 ? $" ({g[0]})" : "")}: no hay a cuál cambiar." : $"Tarjetas encontradas: {string.Join(", ", g)}.";
            }
        }
        catch { }
        return null;
    }

    static bool? Matches(JsonObject op)
    {
        if (op["reg"] is not null)
        {
            var (cur, _) = RegRead((string)op["reg"]!, (string)op["name"]!);
            if (op["kv"] is not null) return KvGet(cur as string, (string)op["kv"]!) == (string)op["value"]!;
            if ((bool?)op["delete"] == true) return cur is null;
            // «absent»: lo que Windows hace cuando el valor no existe (p. ej. el modo juego viene encendido de fábrica)
            if (cur is null && op["absent"] is { } ab) return Same((long)ab, Target(op));
            return cur is not null && Same(cur, Target(op));
        }
        if (op["svc"] is not null)
        {
            var (cur, _) = RegRead($@"HKLM\SYSTEM\CurrentControlSet\Services\{(string)op["svc"]!}", "Start");
            return cur is null ? null : Same(cur, (long)op["start"]!);
        }
        if (op["task"] is not null)
        {
            var t = Task((string)op["task"]!);
            return t is null ? null : (bool)t.Enabled == (bool)op["enabled"]!;
        }
        if (op["power"] is not null) return PowerAc(op) is { } v ? v == (uint)op["ac"]! : null;
        return (string?)op["special"] switch
        {
            "power-ultimate" => CpuAwake(),
            "hibernate-off" => RegRead(@"HKLM\SYSTEM\CurrentControlSet\Control\Power", "HibernateEnabled").value is int h ? h == 0 : null,
            "mouse-wake-off" => MouseWakeOff(),
            "netbios-off" => NetbiosOff(),
            "hyperv-off" => Hyperv.Launch() is { } hv ? hv == "off" : null,
            _ => null,
        };
    }

    static string? BlockedReason(Def d, JsonObject? bk = null)
    {
        // Riesgo bajo: un valor de registro, servicio o tarea con copia exacta del original. Lo demás, primero en la VM.
        if (d.Risk != "bajo" && !d.Tested && !Lab) return "Vigia no lo ofrece todavía: falta comprobar que se deshace sin problemas.";
        // el hipervisor no se apaga si algo del PC lo necesita: se dice qué es
        if (d.Id == "hyperv-off" && CatalogOverride is null && StateOf(d) != "applied" && Hyperv.Bloqueo() is { } usa) return usa;
        // zonas que la persona eligió proteger en la bienvenida: esa zona no se toca
        if (d.Protect is { Length: > 0 } && Protections.Blocking(d.Protect) is { } zone)
            return $"No se toca: «{zone}» está protegido.";
        if (d.MinBuild == 0 && d.Editions is null && !d.Policy) return null;
        var (build, home, managed) = Sys();
        if (d.MinBuild > 0 && build > 0 && build < d.MinBuild) return $"Hace falta Windows build {d.MinBuild} o más nueva; este PC tiene la {build}.";
        if (d.Editions == "pro" && home) return "Microsoft solo la documenta para Pro, Enterprise y Education: en Windows Home no se ofrece.";
        if (d.Policy)
        {
            if (managed) return "Este PC lo administra una organización: sus directivas mandan y Vigia no las cambia.";
            // ya hay una directiva con otro valor y no la puso Vigia: la puso la organización u otro programa, no se pisa
            if (!(bk ?? LoadBackup()).ContainsKey(d.Id) && d.Ops.Select(x => x!.AsObject())
                    .Any(op => op["reg"] is not null && op["kv"] is null && (bool?)op["delete"] != true && RegRead((string)op["reg"]!, (string)op["name"]!).value is not null && Matches(op) == false))
                return "Ya hay una directiva con otro valor (de tu organización u otro programa): Vigia no la cambia.";
        }
        return null;
    }

    /// <summary>Build, si es Home y si está unido a un dominio. Se lee una vez; las pruebas lo sustituyen.</summary>
    internal static Func<(int Build, bool Home, bool Managed)>? SysOverride;
    static (int Build, bool Home, bool Managed)? _sys;
    static (int Build, bool Home, bool Managed) Sys()
    {
        if (SysOverride is not null) return SysOverride();
        if (_sys is { } s) return s;
        int build = 0; bool home = false;
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
            int.TryParse(k?.GetValue("CurrentBuildNumber") as string, out build);
            home = (k?.GetValue("EditionID") as string ?? "").StartsWith("Core", StringComparison.OrdinalIgnoreCase);   // Core, CoreN, CoreSingleLanguage…
        }
        catch { }
        bool managed = false;
        try { managed = Policies.Managed(); } catch { }
        return (_sys = (build, home, managed)).Value;
    }

    /// <summary>Ajustes que Vigia aplicó (tienen copia del original) y que ya no están puestos: los deshizo Windows u otro programa.</summary>
    public static List<TweakView> Undone()
    {
        lock (Gate)
        {
            var bk = LoadBackup();
            return List().Where(t => bk.ContainsKey(t.Id) && (t.State == "off" || t.State == "partial")).ToList();
        }
    }

    // ---------- aplicar / revertir ----------
    // Lista positiva: un grupo nuevo nunca entra en el lote por accidente. El catálogo es embebido.
    /// <summary>«La mejor configuración»: lo visible que entra en el botón de arriba aunque cambie cómo se ve Windows (lo pidió el dueño:
    /// «que en la barra de tareas solo salga el logo»). La interfaz enseña antes «Lo que cambia» de cada uno y pide confirmar.</summary>
    internal static readonly string[] BestVisible = ["taskbar-icons", "taskbar-translucent", "start-recs-off", "file-extensions", "search-icon"];

    /// <summary>Destinos opuestos de la misma preferencia: un lote nunca lleva los dos (se rechaza antes de escribir nada).</summary>
    internal static readonly (string A, string B, string Msg)[] Opposites = [
        ("taskbar-icons", "taskbar-nogroup", "Elige solo una opción: iconos agrupados o ventanas sin agrupar."),
        ("taskbar-translucent", "transparency-off", "Elige solo una opción: la barra translúcida o sin transparencia."),
        ("taskbar-translucent", "accent-taskbar", "Elige solo una opción: la barra translúcida o con tu color de énfasis."),
    ];

    // Lo común a los dos caminos va fuera del paréntesis: nada retirado, experimental, de riesgo medio o con reinicio.
    static bool SafeForBatch(Def d) => !d.Retired && d.Risk == "bajo" && !d.Reboot
        && d.Status is "recommended" or "optional"
        && (BestVisible.Contains(d.Id)
            || string.IsNullOrEmpty(d.Ask)
               && d.Group is "Windows" or "Rendimiento" or "Juegos" or "Privacidad" or "Ratón y teclado" or "Almacenamiento" or "Memoria"
               && d.Id is not ("print-off" or "boot-info" or "hags" or "hibernate-off" or "wer-off" or "update-control" or "transparency-off"));   // la transparencia la decide cada uno (el dueño la quiere encendida)

    static bool ValidBackup(Def d, JsonObject bk)
    {
        try {
            if (bk[d.Id] is not JsonObject saved || CheckSnapshot(new JsonObject { ["id"] = d.Id, ["saved"] = saved.DeepClone() }) is not null) return false;
            // Una copia vacía o incompleta no autoriza un Deshacer que podría borrar valores.
            for (int i = 0; i < d.Ops.Count; i++) {
                var op = d.Ops[i]!.AsObject(); if ((bool?)op["post"] == true) continue;
                var snap = saved[i.ToString()] as JsonObject;
                if (op["reg"] is not null && (op["kv"] is null ? !ValidSnap(snap) : snap is null || !snap.ContainsKey("kvOld"))) return false;
                if (op["svc"] is not null && (!ValidSnap(snap?["start"]) || !ValidSnap(snap?["delayed"]))) return false;
                if (op["task"] is not null && Task((string)op["task"]!) is not null && snap?["enabled"]?.GetValueKind() != JsonValueKind.True && snap?["enabled"]?.GetValueKind() != JsonValueKind.False) return false;
                if (op["power"] is not null && (snap?["scheme"] is null || snap["ac"] is null)) return false;
                if ((string?)op["special"] is "power-ultimate" && !Guid.TryParse((string?)snap?["active"], out _)) return false;
                if ((string?)op["special"] is "hibernate-off" && snap?["on"]?.GetValueKind() is not (JsonValueKind.True or JsonValueKind.False)) return false;
                if ((string?)op["special"] is "mouse-wake-off" && snap?["mice"] is not JsonObject) return false;
                if ((string?)op["special"] is "netbios-off" && snap?["ifaces"] is not JsonObject) return false;
            }
            return true;
        } catch { return false; }
    }

    static void Progress(Action<TweakProgress>? report, string id, string phase, int completed, int total)
    { try { report?.Invoke(new(id, phase, completed, total)); } catch { /* una desconexión de UI no interrumpe rollback */ } }

    public static TweakBatch Apply(IEnumerable<string> ids, bool restorePoint = true, bool safeBatch = false, Action<TweakProgress>? progress = null)
    {
        // No depender del orden del catálogo ni permitir que un lote aplique dos destinos opuestos.
        ids = ids.Distinct().ToArray();
        var clash = Opposites.FirstOrDefault(p => ids.Contains(p.A) && ids.Contains(p.B));
        if (clash.A is not null)
            return new(false, null, Catalog().Where(d => ids.Contains(d.Id)).Select(d => new TweakResult(d.Id, false, StateOf(d), clash.Msg)).ToArray(), false);
        if (CatalogOverride is null && Catalog().Any(d => ids.Contains(d.Id) && (!safeBatch || SafeForBatch(d)))) Backups.EnsureOriginal();   // antes del bloqueo: la copia original también lee los ajustes (mismo orden siempre)
        lock (Gate)
        {
            var defs = Catalog().Where(d => ids.Contains(d.Id)).ToList();
            var results = new List<TweakResult>();
            var bk = LoadBackup();
            if (safeBatch) {
                results.AddRange(defs.Where(d => !SafeForBatch(d)).Select(d => new TweakResult(d.Id, false, StateOf(d), "Este ajuste requiere una decisión individual; no entra en el lote seguro.")));
                defs = defs.Where(SafeForBatch).ToList();
            }
            string? rp = null;
            var todo = defs.Where(d => BlockedReason(d) is null && (!bk.ContainsKey(d.Id) || ValidBackup(d, bk)) && StateOf(d) is not ("applied" or "na")).ToList();
            if (restorePoint && todo.Count > 0 && CatalogOverride is null)
            {
                var r = RestorePoint.Create("Vigia: antes de aplicar ajustes");
                rp = r.Message;
                if (!r.Ok) { Log($"punto de restauración: {r.Message}"); }
            }
            // copia de seguridad del estado de antes; sin copia no se cambia nada
            if (todo.Count > 0 && CatalogOverride is null &&
                Backups.Save("ajustes", todo.Count == 1 ? $"Aplicar: {todo[0].Title}" : $"Aplicar {todo.Count} ajustes",
                    todo.Select(SnapshotOf), rp) is null)
                return new(false, rp, todo.Select(d => new TweakResult(d.Id, false, StateOf(d), "No pude guardar la copia de seguridad; no cambié nada.")).ToArray(), false);
            var rejected = results.Count;
            foreach (var d in defs)
            {
                Progress(progress, d.Id, "apply", results.Count - rejected, defs.Count);
                if (BlockedReason(d) is string why) { results.Add(new(d.Id, false, StateOf(d), why)); continue; }
                if (StateOf(d) == "applied") { results.Add(new(d.Id, true, "applied", null)); continue; }
                if (StateOf(d) == "na") { results.Add(new(d.Id, true, "na", null)); continue; }   // no aplica en este PC: no se toca
                if (bk.ContainsKey(d.Id) && !ValidBackup(d, bk)) {
                    results.Add(new(d.Id, false, StateOf(d), "Sin respaldo verificable del valor original. Abre Copias de seguridad.")); continue;
                }
                var ops = d.Ops.Select(x => x!.AsObject()).ToList();
                bool fresh = false; JsonObject? before = null; int done = -1; string? plan0 = null;
                try
                {
                    if (!bk.ContainsKey(d.Id)) { bk[d.Id] = Capture(d); SaveBackup(bk); fresh = true; }   // el original, solo la primera vez
                    before = fresh ? bk[d.Id]!.AsObject() : Capture(d);   // cómo estaba justo antes de este intento
                    plan0 = (string?)bk[d.Id]!["createdPlan"];
                    for (int i = 0; i < ops.Count; i++) { done = i; ApplyOp(ops[i], bk[d.Id]!.AsObject(), i); }
                    SaveBackup(bk);
                    var st = StateOf(d);
                    Log($"aplicar {d.Id}: {st}");
                    results.Add(new(d.Id, st is "applied" or "na", st, st is "applied" or "na" ? null : "Algunos valores no quedaron como se esperaba."));
                }
                catch (Exception e)
                {
                    // falló a mitad: lo que ya se cambió en este intento vuelve a como estaba, para no dejar el ajuste a medias
                    var undone = before is not null && Undo(d, ops, done, before, bk, fresh, plan0);
                    SaveBackup(bk);
                    Log($"aplicar {d.Id}: ERROR {e.Message}; {(undone ? "deshecho" : "no se pudo deshacer todo")}");
                    results.Add(new(d.Id, false, StateOf(d), undone
                        ? $"{e.Message.TrimEnd('.')}. No se cambió nada: quedó como estaba."
                        : $"{e.Message.TrimEnd('.')}. No se pudo dejar todo como estaba; usa Revertir o la copia de seguridad."));
                }
            }
            Progress(progress, "", "apply", defs.Count, defs.Count);
            ShellNotify(defs.Where(d => results.Any(r => r.Id == d.Id && r.Ok)));
            return new(results.All(r => r.Ok), rp, results.ToArray(), defs.Any(d => d.Reboot && results.Any(r => r.Id == d.Id && r.Ok)));
        }
    }

    /// <summary>Deshace las operaciones 0..<paramref name="last"/> de un intento fallido, de la última a la primera.</summary>
    static bool Undo(Def d, List<JsonObject> ops, int last, JsonObject before, JsonObject bk, bool fresh, string? plan0)
    {
        var ok = true;
        var snap = (JsonObject)before.DeepClone();
        // si este intento creó el plan de energía de Vigia, RevertOp lo borra; si ya existía antes, se queda
        var made = (string?)bk[d.Id]?["createdPlan"];
        if (made is { Length: > 0 } && made != plan0) snap["createdPlan"] = made; else snap.Remove("createdPlan");
        for (int j = last; j >= 0; j--)
        {
            try { RevertOp(ops[j], snap, j); }
            catch (Exception e) { ok = false; Log($"deshacer {d.Id} op {j}: ERROR {e.Message}"); }
        }
        if (made is { Length: > 0 } && made != plan0 && ok) bk[d.Id]!.AsObject().Remove("createdPlan");
        // si la copia se hizo en este intento y todo volvió, no queda nada aplicado que revertir
        if (fresh && ok && StateOf(d) == "off") bk.Remove(d.Id);
        return ok;
    }

    public static TweakBatch Revert(IEnumerable<string> ids, Action<TweakProgress>? progress = null)
    {
        if (CatalogOverride is null) Backups.EnsureOriginal();
        lock (Gate)
        {
            var bk = LoadBackup();
            var undo = All().Where(d => ids.Contains(d.Id) && ValidBackup(d, bk)).ToList();
            if (undo.Count > 0 && CatalogOverride is null &&
                Backups.Save("ajustes", undo.Count == 1 ? $"Revertir: {undo[0].Title}" : $"Revertir {undo.Count} ajustes", undo.Select(SnapshotOf)) is null)
                return new(false, null, undo.Select(d => new TweakResult(d.Id, false, StateOf(d), "No pude guardar la copia de seguridad; no cambié nada.")).ToArray(), false);
            var results = new List<TweakResult>();
            var requested = All().Where(d => ids.Contains(d.Id)).ToList();
            foreach (var d in requested)
            {
                Progress(progress, d.Id, "revert", results.Count, requested.Count);
                if (!ValidBackup(d, bk) || bk[d.Id] is not JsonObject saved)
                {
                    var now = StateOf(d);   // sin copia porque nunca se aplicó: si no aplica en este PC, no hay nada que revertir
                    results.Add(now is "na" ? new(d.Id, true, now, null) : new(d.Id, false, now, "Sin respaldo verificable del valor original. Abre Copias de seguridad."));
                    continue;
                }
                try
                {
                    var ops = d.Ops.Select(x => x!.AsObject()).ToList();
                    for (int i = ops.Count - 1; i >= 0; i--) if ((bool?)ops[i]["post"] != true) RevertOp(ops[i], saved, i);
                    for (int i = 0; i < ops.Count; i++) if ((bool?)ops[i]["post"] == true) RevertOp(ops[i], saved, i);
                    bk.Remove(d.Id); SaveBackup(bk);
                    Log($"revertir {d.Id}: {StateOf(d)}");
                    results.Add(new(d.Id, true, StateOf(d), null));
                }
                catch (Exception e) { Log($"revertir {d.Id}: ERROR {e.Message}"); results.Add(new(d.Id, false, StateOf(d), e.Message)); }
            }
            Progress(progress, "", "revert", requested.Count, requested.Count);
            ShellNotify(requested.Where(d => results.Any(r => r.Id == d.Id && r.Ok)));
            return new(results.All(r => r.Ok), null, results.ToArray(), All().Any(d => d.Reboot && ids.Contains(d.Id)));
        }
    }

    // ---------- para las copias de seguridad (Backups.cs) ----------
    internal static JsonObject SnapValue(string path, string name) => Snap(path, name);
    internal static void RestoreValue(string path, string name, JsonObject s) => Restore(path, name, s);

    internal static JsonObject? SnapshotItem(string id)
    {
        lock (Gate) return All().FirstOrDefault(d => d.Id == id) is { } d ? SnapshotOf(d) : null;
    }

    /// <summary>Estado actual de todos los ajustes del catálogo (para la copia «original»).</summary>
    internal static List<JsonObject> SnapshotAll()
    {
        lock (Gate) return Catalog().Select(SnapshotOf).ToList();
    }

    static JsonObject SnapshotOf(Def d) => new()
    {
        ["t"] = "tweak", ["id"] = d.Id, ["label"] = d.Title, ["saved"] = Capture(d),
        ["orig"] = LoadBackup()[d.Id]?.DeepClone(),   // el valor original de antes de Vigia, para que «Revertir» siga funcionando
    };

    /// <summary>Deja cada valor del ajuste como estaba en la copia (aplicado o no).</summary>
    internal static void RestoreSnapshot(JsonObject it)
    {
        lock (Gate)
        {
            var id = (string)it["id"]!;
            var d = All().FirstOrDefault(x => x.Id == id) ?? throw new InvalidOperationException("Ese ajuste ya no está en el catálogo.");
            var saved = it["saved"]!.AsObject();
            var ops = d.Ops.Select(x => x!.AsObject()).ToList();
            for (int i = ops.Count - 1; i >= 0; i--)
            {
                var s = saved[i.ToString()] as JsonObject;
                switch ((string?)ops[i]["special"])
                {
                    // estos se restauran en los dos sentidos; RevertOp solo sabe volver al original
                    case "hibernate-off":
                        if (s is not null) PowerNative.SetHibernate((bool?)s["on"] == true);
                        break;
                    case "power-ultimate":
                        if ((string?)s?["active"] is { Length: > 0 } prev && Guid.TryParse(prev, out var pg)) PowerNative.SetActive(pg);
                        break;
                    case "hyperv-off":
                        if ((string?)s?["launch"] is { } lt2) Hyperv.SetLaunch(lt2);
                        break;
                    default: RevertOp(ops[i], saved, i); break;
                }
            }
            // copias de antes de separar el ajuste en dos: esa parte vuelve con las operaciones del ajuste nuevo
            foreach (var (from, oi, to, oj) in Moved)
                if (from == id && saved[oi.ToString()] is JsonObject sv && All().FirstOrDefault(x => x.Id == to) is { } nd && oj < nd.Ops.Count)
                    RevertOp(nd.Ops[oj]!.AsObject(), new JsonObject { [oj.ToString()] = sv.DeepClone() }, oj);
            var bk = LoadBackup();
            if (StateOf(d) == "off") bk.Remove(id);
            else if (!bk.ContainsKey(id) && it["orig"] is JsonObject orig) bk[id] = orig.DeepClone();
            SaveBackup(bk);
            Log($"restaurar copia {id}: {StateOf(d)}");
        }
    }

    /// <summary>Guarda el valor actual de cada operación: {"0": {...}, "1": {...}, "power": {...}}.</summary>
    static JsonObject Capture(Def d)
    {
        var o = new JsonObject { ["at"] = DateTime.Now.ToString("s") };
        for (int i = 0; i < d.Ops.Count; i++)
        {
            var op = d.Ops[i]!.AsObject();
            if (op["reg"] is not null && op["kv"] is not null)
                o[i.ToString()] = new JsonObject { ["kvOld"] = KvGet(RegRead((string)op["reg"]!, (string)op["name"]!).value as string, (string)op["kv"]!) };
            else if (op["reg"] is not null) o[i.ToString()] = Snap((string)op["reg"]!, (string)op["name"]!);
            else if (op["svc"] is not null)
            {
                var k = $@"HKLM\SYSTEM\CurrentControlSet\Services\{(string)op["svc"]!}";
                o[i.ToString()] = new JsonObject { ["start"] = Snap(k, "Start"), ["delayed"] = Snap(k, "DelayedAutostart") };
            }
            else if (op["task"] is not null && Task((string)op["task"]!) is { } t) o[i.ToString()] = new JsonObject { ["enabled"] = (bool)t.Enabled };
            else if (op["power"] is not null && Active() is { } pg && PowerAc(op) is { } pv) o[i.ToString()] = new JsonObject { ["scheme"] = pg.ToString(), ["ac"] = pv };
            else if ((string?)op["special"] == "power-ultimate") o[i.ToString()] = new JsonObject { ["active"] = ActiveScheme() };
            // sin dato de Windows (HibernateEnabled no existe) no se guarda nada: restaurar no debe apagar la hibernación por suponer
            else if ((string?)op["special"] == "hibernate-off") { if (Matches(op) is bool hm) o[i.ToString()] = new JsonObject { ["on"] = !hm }; }
            // sin poder leer la opción de arranque no se guarda nada, y entonces el ajuste no se aplica: sin copia no se toca
            else if ((string?)op["special"] == "hyperv-off") { if (Hyperv.Launch() is { } hvl) o[i.ToString()] = new JsonObject { ["launch"] = hvl }; }
            else if ((string?)op["special"] == "mouse-wake-off")
                o[i.ToString()] = new JsonObject { ["mice"] = MouseWakeBackup(ReadMouseWake()) };
            else if ((string?)op["special"] == "netbios-off")
            {
                var f = new JsonObject();
                foreach (var n in NetbtIfaces()) f[n] = Snap($@"{NetbtRoot}\{n}", "NetbiosOptions");
                o[i.ToString()] = new JsonObject { ["ifaces"] = f };
            }
        }
        return o;
    }

    static void ApplyOp(JsonObject op, JsonObject saved, int i)
    {
        if (op["reg"] is not null)
        {
            if (op["kv"] is not null) KvWrite((string)op["reg"]!, (string)op["name"]!, (string)op["kv"]!, (string)op["value"]!);
            else if ((bool?)op["delete"] == true) RegDelete((string)op["reg"]!, (string)op["name"]!);
            else RegWrite((string)op["reg"]!, (string)op["name"]!, (string?)op["type"] ?? "dword", Target(op));
        }
        else if (op["svc"] is not null)
        {
            var k = $@"HKLM\SYSTEM\CurrentControlSet\Services\{(string)op["svc"]!}";
            if (RegRead(k, "Start").value is not null) SvcStart((string)op["svc"]!, (long)op["start"]!);
        }
        else if (op["task"] is not null && Task((string)op["task"]!) is { } t) t.Enabled = (bool)op["enabled"]!;
        else if (op["power"] is not null) { if (Active() is { } pg) PowerSetAc(pg, op, (uint)op["ac"]!); }
        else switch ((string?)op["special"])
        {
            case "hyperv-off":
                // última comprobación justo antes de escribir: entre listar y pulsar pudo arrancar una VM o encenderse la integridad de memoria
                if (Hyperv.Bloqueo() is { } usa) throw new InvalidOperationException(usa);
                // sin la copia de cómo estaba el arranque no se escribe: «Deshacer» tiene que poder devolverlo
                if ((string?)saved[i.ToString()]?["launch"] is null) throw new InvalidOperationException("Windows no dejó leer la opción de arranque: hace falta abrir Vigia como administrador.");
                Hyperv.SetLaunch("off");
                break;
            case "power-ultimate":
                if (CpuMin100() == true) break;   // pedido a mano: el plan de Vigia aunque Windows esté en «Máximo rendimiento»
                // Plan propio «Vigia»: copia de Máximo rendimiento (o de Alto rendimiento si Windows no la tiene) con el
                // procesador al 100 % enchufado. Así sirve aunque el usuario ya tenga un plan que se llame igual pero ahorre.
                var vg = FindVigia();
                if (vg is null)
                {
                    foreach (var src in new[] { "e9a42b02-d5df-448d-aa00-03f14749eb61", "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", "381b4222-f694-41f0-9685-ff5bb260df2e" })
                        if ((vg = PowerNative.Duplicate(new Guid(src))) is not null) break;
                    if (vg is null) throw new Exception("Windows no dejó crear el plan de energía de Vigia.");
                    saved["createdPlan"] = vg.Value.ToString();
                    PowerNative.Rename(vg.Value, "Vigia", "Plan de Vigia: enchufado, el procesador no baja de velocidad.");
                }
                var plan = vg.Value;
                Guid cpuSub = new("54533251-82be-4824-96c1-47b60b740d00"), cpuMin = new("893dee8e-2bef-41e0-89c6-b55d0929964c");
                var wr = PowerWriteACValueIndex(IntPtr.Zero, ref plan, ref cpuSub, ref cpuMin, 100);
                if (wr != 0) throw new Exception($"No se pudo configurar el plan de energía ({wr}).");
                PowerNative.SetActive(plan);
                break;
            case "hibernate-off": PowerNative.SetHibernate(false); break;
            case "mouse-wake-off": SetMouseWake(saved[i.ToString()]?["mice"] as JsonObject, false); break;
            case "mouse-refresh": MouseRefresh(); break;
            // NetBIOS sobre TCP/IP, tarjeta por tarjeta (2 = apagado). Vale al reconectar la red o al reiniciar.
            case "netbios-off": foreach (var n in NetbtIfaces()) RegWrite($@"{NetbtRoot}\{n}", "NetbiosOptions", "dword", 2L); break;
        }
    }

    static void RevertOp(JsonObject op, JsonObject saved, int i)
    {
        var s = saved[i.ToString()] as JsonObject;
        if (op["reg"] is not null && op["kv"] is not null && s is not null) KvWrite((string)op["reg"]!, (string)op["name"]!, (string)op["kv"]!, (string?)s["kvOld"]);
        else if (op["reg"] is not null && s is not null) Restore((string)op["reg"]!, (string)op["name"]!, s);
        else if (op["svc"] is not null && s is not null)
        {
            var k = $@"HKLM\SYSTEM\CurrentControlSet\Services\{(string)op["svc"]!}";
            var st = s["start"]!.AsObject();
            if (!JsonNode.DeepEquals(Snap(k, "Start"), st) && (bool?)st["existed"] == true && (string?)st["type"] == "dword")
                SvcStart((string)op["svc"]!, long.Parse((string)st["value"]!));
            try { Restore(k, "DelayedAutostart", s["delayed"]!.AsObject()); }
            catch (UnauthorizedAccessException)
            {
                if ((string?)s["delayed"]!["value"] == "1") ServiceNative.SetStart((string)op["svc"]!, "delayed-auto");
            }
        }
        else if (op["task"] is not null && s is not null && Task((string)op["task"]!) is { } t) t.Enabled = (bool)s["enabled"]!;
        else if (op["power"] is not null && s is not null)
        {
            // al plan donde estaba; si ese plan ya no existe (p. ej. el de Vigia se borró), no hay nada que devolver
            if (Guid.TryParse((string?)s["scheme"], out var sg)) try { PowerSetAc(sg, op, (uint)s["ac"]!); } catch { }
        }
        else switch ((string?)op["special"])
        {
            case "power-ultimate":
                if ((string?)s?["active"] is { Length: > 0 } prev && Guid.TryParse(prev, out var pg)) PowerNative.SetActive(pg);
                if ((string?)saved["createdPlan"] is { Length: > 0 } made && Guid.TryParse(made, out var mg)) PowerNative.Delete(mg);
                break;
            case "hibernate-off": if ((bool?)s?["on"] == true) PowerNative.SetHibernate(true); break;
            // al valor exacto que tenía: «auto», o quitar la opción si no estaba puesta
            case "hyperv-off": if ((string?)s?["launch"] is { } lt && lt != "off") Hyperv.SetLaunch(lt); break;
            case "mouse-wake-off": SetMouseWake(s?["mice"] as JsonObject, true); break;
            case "mouse-refresh": MouseRefresh(); break;
            case "netbios-off":
                // solo las tarjetas que estaban en la copia y que siguen existiendo; una tarjeta nueva se queda como esté
                if (s?["ifaces"] is JsonObject fs)
                    foreach (var (n, v) in fs)
                        if (NetbtRx.IsMatch(n) && v is JsonObject sv && NetbtIfaces().Contains(n, StringComparer.OrdinalIgnoreCase)) Restore($@"{NetbtRoot}\{n}", "NetbiosOptions", sv);
                break;
        }
    }

    // ---------- Permiso de los ratones para despertar el PC ----------
    // Se cruza la clase PnP (sin nombres traducidos) con la instancia exacta de energía.
    internal static Dictionary<string, bool> SelectMouseWake(IEnumerable<(string Class, string Id)> devices,
        IEnumerable<(string Instance, bool Enable)> wake)
    {
        var mice = devices.Where(d => string.Equals(d.Class, "Mouse", StringComparison.OrdinalIgnoreCase))
            .Select(d => d.Id + "_0").ToHashSet(StringComparer.OrdinalIgnoreCase);
        return wake.Where(w => mice.Contains(w.Instance)).ToDictionary(w => w.Instance, w => w.Enable, StringComparer.OrdinalIgnoreCase);
    }

    internal static Func<Dictionary<string, bool>>? MouseWakeOverride;
    static Dictionary<string, bool> ReadMouseWake()
    {
        if (MouseWakeOverride is not null) return MouseWakeOverride();
        try { return ReadMouseWakeCore(); }
        catch (Exception e) { throw new Exception($"No se pudo leer el permiso de los ratones para despertar el PC: {e.Message}", e); }
    }

    static Dictionary<string, bool> ReadMouseWakeCore()
    {
        using var pq = new ManagementObjectSearcher("SELECT PNPClass, PNPDeviceID FROM Win32_PnPEntity WHERE PNPClass='Mouse'");
        using var ps = pq.Get();
        var devices = new List<(string Class, string Id)>();
        foreach (ManagementObject p in ps)
            using (p)
                if (p["PNPClass"] is string cls && p["PNPDeviceID"] is string id) devices.Add((cls, id));
        using var wq = new ManagementObjectSearcher(@"root\wmi", "SELECT InstanceName, Enable FROM MSPower_DeviceWakeEnable");
        using var ws = wq.Get();
        var wake = new List<(string Instance, bool Enable)>();
        foreach (ManagementObject w in ws)
            using (w)
            {
                if (w["InstanceName"] is not string name) continue;
                if (devices.Any(d => string.Equals(d.Id + "_0", name, StringComparison.OrdinalIgnoreCase)))
                {
                    if (w["Enable"] is not bool enabled) throw new Exception("No se pudo leer el permiso del ratón para despertar el PC.");
                    wake.Add((name, enabled));
                }
            }
        return SelectMouseWake(devices, wake);
    }

    static bool? MouseWakeOff()
    {
        try { var mice = ReadMouseWake(); return mice.Count == 0 ? null : mice.All(m => !m.Value); }
        catch { return null; }
    }

    internal static JsonObject MouseWakeBackup(IReadOnlyDictionary<string, bool> mice)
    {
        var saved = new JsonObject();
        foreach (var (name, enabled) in mice) if (enabled) saved[name] = true;
        return saved;
    }

    // La misma selección se usa al aplicar y al deshacer: nunca activa uno que estaba apagado.
    internal static string[] MouseWakeTargets(JsonObject saved, IReadOnlyDictionary<string, bool> mice) =>
        saved.Where(s => s.Value is JsonValue v && v.TryGetValue<bool>(out var enabled) && enabled)
            .Select(s => s.Key).Where(n => mice.Keys.Contains(n, StringComparer.OrdinalIgnoreCase)).ToArray();

    static void SetMouseWake(JsonObject? saved, bool enable)
    {
        if (saved is null) throw new Exception("Falta la copia del permiso de los ratones para despertar el PC.");
        try
        {
            using var identity = System.Security.Principal.WindowsIdentity.GetCurrent();
            if (!new System.Security.Principal.WindowsPrincipal(identity).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator))
                throw new Exception("Hace falta ejecutar Vigia como administrador.");
            var targets = MouseWakeTargets(saved, ReadMouseWake()).ToHashSet(StringComparer.OrdinalIgnoreCase);
            if (targets.Count == 0) return;
            using var q = new ManagementObjectSearcher(@"root\wmi", "SELECT * FROM MSPower_DeviceWakeEnable");
            using var rows = q.Get();
            foreach (ManagementObject w in rows)
                using (w)
                {
                    if (w["InstanceName"] is not string name || !targets.Contains(name)) continue;
                    try { w["Enable"] = enable; w.Put(); }
                    catch (ManagementException e) when (e.ErrorCode == ManagementStatus.NotFound) { } // se desconectó después de leerlo
                }
        }
        catch (Exception e) { throw new Exception($"No se pudo cambiar el permiso de los ratones para despertar el PC: {e.Message}", e); }
    }

    // ---------- NetBIOS sobre TCP/IP ----------
    // Cada tarjeta de red tiene su clave Tcpip_{GUID}; NetbiosOptions: 0 = lo que diga el router, 1 = encendido, 2 = apagado.
    internal static string NetbtRoot = @"HKLM\SYSTEM\CurrentControlSet\Services\NetBT\Parameters\Interfaces";   // las pruebas lo cambian
    static readonly Regex NetbtRx = new(@"^Tcpip_\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}$", RegexOptions.Compiled);

    static List<string> NetbtIfaces()
    {
        if (FixtureKey(NetbtRoot)) return RegistryFixture!.Keys.Where(k => k.StartsWith(NetbtRoot + "\\", StringComparison.OrdinalIgnoreCase))
            .Select(k => k[(NetbtRoot.Length + 1)..].Split('\0')[0]).Where(n => NetbtRx.IsMatch(n)).Distinct().ToList();
        try
        {
            var (root, sub) = Split(NetbtRoot);
            using (root) using (var k = root.OpenSubKey(sub)) return k?.GetSubKeyNames().Where(n => NetbtRx.IsMatch(n)).ToList() ?? [];
        }
        catch { return []; }
    }

    /// <summary>true si está apagado en todas las tarjetas (o el servicio NetBT está desactivado); null si no hay tarjetas.</summary>
    static bool? NetbiosOff()
    {
        if (NetbtRoot.StartsWith(@"HKLM\SYSTEM\", StringComparison.OrdinalIgnoreCase)
            && RegRead(@"HKLM\SYSTEM\CurrentControlSet\Services\NetBT", "Start").value is int st && st == 4) return true;
        var ifs = NetbtIfaces();
        if (ifs.Count == 0) return null;
        return ifs.All(n => RegRead($@"{NetbtRoot}\{n}", "NetbiosOptions").value is int v && v == 2);
    }

    // ---------- registro ----------
    static (RegistryKey root, string sub) Split(string path)
    {
        var i = path.IndexOf('\\');
        var root = path[..i] switch
        {
            "HKLM" => RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64),
            "HKCU" when DesktopHive() is not null => RegistryKey.OpenBaseKey(RegistryHive.Users, RegistryView.Registry64),
            "HKCU" => RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, RegistryView.Registry64),
            "HKU" => RegistryKey.OpenBaseKey(RegistryHive.Users, RegistryView.Registry64),
            var h => throw new ArgumentException($"Raíz de registro no admitida: {h}"),
        };
        var sub = path[(i + 1)..];
        return path[..i] == "HKCU" && DesktopHive() is { } s ? (root, s + "\\" + sub) : (root, sub);
    }

    // ---------- de quién es «HKCU» ----------
    // Vigia corre como administrador. Si la cuenta del escritorio es estándar, Windows pide la contraseña de OTRA cuenta y
    // HKCU pasa a ser el registro de esa otra cuenta: el modo juego (y todo lo de «tu usuario») se leía y se cambiaba donde
    // no es, y Vigia decía «Apagado» aunque en Configuración saliera encendido. Ahora se usa el registro de quien tiene la
    // sesión abierta (la misma sesión de Windows donde corre Vigia), si está cargado.
    [DllImport("wtsapi32.dll", CharSet = CharSet.Unicode)] static extern bool WTSQuerySessionInformationW(IntPtr server, int session, int cls, out IntPtr buf, out int bytes);
    [DllImport("wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr p);
    static string? Wts(int cls)
    {
        if (!WTSQuerySessionInformationW(IntPtr.Zero, -1, cls, out var b, out _) || b == IntPtr.Zero) return null;
        try { return Marshal.PtrToStringUni(b); } finally { WTSFreeMemory(b); }
    }

    /// <summary>SID de quien tiene abierta la sesión de Windows donde corre Vigia (null si no hay nadie, p. ej. un servicio).</summary>
    internal static string? SessionUserSid()
    {
        try
        {
            var (u, d) = (Wts(5), Wts(7));   // WTSUserName, WTSDomainName
            if (string.IsNullOrEmpty(u)) return null;
            return new System.Security.Principal.NTAccount(d ?? "", u).Translate(typeof(System.Security.Principal.SecurityIdentifier)).Value;
        }
        catch { return null; }
    }

    /// <summary>Qué registro de usuario usar: null = el propio (HKCU de siempre); si no, el SID de la sesión.</summary>
    internal static string? HiveFor(string? me, string? session, Func<string, bool> loaded) =>
        me is null || session is null || session.Equals(me, StringComparison.OrdinalIgnoreCase) || !PersonSid(session) || !loaded(session) ? null : session;

    /// <summary>Cuenta de una persona: local o de Microsoft (S-1-5-21-…) o de trabajo o escuela (Entra ID, S-1-12-1-…).
    /// Las de trabajo o escuela se quedaban fuera: en esos PC se leía el registro del administrador y no el de quien juega.</summary>
    static bool PersonSid(string sid) => sid.StartsWith("S-1-5-21-", StringComparison.Ordinal) || sid.StartsWith("S-1-12-1-", StringComparison.Ordinal);

    /// <summary>De qué cuenta es el registro que se leyó, sin nombres ni identificadores.</summary>
    internal static string HiveNote(string? me, string? session, string? hive) =>
        session is null ? "Registro leído: el de la cuenta con la que corre Vigia; no se pudo saber quién tiene la sesión abierta."
        : me is not null && session.Equals(me, StringComparison.OrdinalIgnoreCase) ? "Registro leído: el de tu cuenta."
        : hive is not null ? "Registro leído: el de quien tiene la sesión abierta; Vigia corre con otra cuenta de administrador."
        : "Registro leído: el de la cuenta con la que corre Vigia, que no es la de la sesión abierta. Lo que marca puede no ser lo tuyo.";

    /// <summary>Qué leyó Vigia para decidir el estado de un ajuste: cada valor de registro con lo que hay ahora, de qué
    /// cuenta es ese registro, y la versión de Vigia y de Windows. Sale en «Lo medido» y en «Copiar resumen», para que un
    /// «dice apagado y lo tengo encendido» llegue con su causa. Solo lee.</summary>
    internal static List<string> Evidence(string id)
    {
        var res = new List<string>();
        try
        {
            var d = Catalog().FirstOrDefault(x => x.Id == id);
            if (d is null) return res;
            var ops = d.Ops.Select(x => x!.AsObject()).Concat(d.Alt?.SelectMany(s => s!.AsArray().Select(x => x!.AsObject())) ?? [])
                .Where(op => op["reg"] is not null && op["kv"] is null).ToList();
            foreach (var g in ops.GroupBy(op => ((string)op["reg"]! + "|" + (string)op["name"]!).ToUpperInvariant()))
            {
                var op = g.First();
                var name = (string)op["name"]!;
                var cur = RegRead((string)op["reg"]!, name).value;
                var shown = cur switch { null => null, byte[] b => Convert.ToHexString(b.AsSpan(0, Math.Min(b.Length, 16))), _ => cur.ToString() };
                if (shown is { Length: > 40 }) shown = shown[..40];
                var del = (bool?)op["delete"] == true;
                res.Add(shown is null ? (del || op["absent"] is not null ? $"{name}: no existe (así cuenta como puesto)." : $"{name}: no existe.")
                    : del ? $"{name} = {shown} (puesto sería que no exista)."
                    : Matches(op) == true ? $"{name} = {shown} (así cuenta como puesto)." : $"{name} = {shown} (puesto sería {Target(op)}).");
            }
            if (ops.Any(op => ((string)op["reg"]!).StartsWith("HKCU", StringComparison.OrdinalIgnoreCase)))
                res.Add(HiveNote(System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value, SessionUserSid(), DesktopHive()));
            res.Add($"Vigia {Updates.Current} en Windows compilación {Sys().Build}.");
        }
        catch { }
        return res;
    }

    static bool _hiveDone; static string? _hive;
    internal static string? HiveTest;   // solo el autotest
    internal static string? DesktopHive()
    {
        if (HiveTest is not null) return HiveTest;
        if (RegistryFixture is not null) return null;
        if (_hiveDone) return _hive;
        _hive = HiveFor(System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value, SessionUserSid(), s =>
        {
            try { using var u = RegistryKey.OpenBaseKey(RegistryHive.Users, RegistryView.Registry64); using var k = u.OpenSubKey(s + @"\Software"); return k is not null; }
            catch { return false; }
        });
        _hiveDone = true;
        return _hive;
    }

    // Exclusivamente autopruebas: clave HKCU de fixture; nunca intercepta destinos reales.
    static Dictionary<string, (object? value, RegistryValueKind kind)>? RegistryFixture;
    static bool FixtureKey(string path) => RegistryFixture is not null && path.StartsWith(@"HKCU\Software\Vigia\SelfTest", StringComparison.OrdinalIgnoreCase);
    static (object? value, RegistryValueKind kind) RegRead(string path, string name)
    {
        if (FixtureKey(path)) return RegistryFixture!.GetValueOrDefault(path + "\0" + name, (null, RegistryValueKind.Unknown));
        var (root, sub) = Split(path);
        using (root) using (var k = root.OpenSubKey(sub))
        {
            if (k?.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames) is not { } v) return (null, RegistryValueKind.Unknown);
            return (v, k.GetValueKind(name));
        }
    }

    static void RegWrite(string path, string name, string type, object value)
    {
        if (FixtureKey(path)) {
            RegistryFixture![path + "\0" + name] = type switch {
                "dword" => (unchecked((int)(uint)Convert.ToInt64(value)), RegistryValueKind.DWord),
                "qword" => (Convert.ToInt64(value), RegistryValueKind.QWord),
                "string" => (value.ToString(), RegistryValueKind.String),
                _ => throw new ArgumentException(type)
            }; return;
        }
        var (root, sub) = Split(path);
        using (root) using (var k = root.CreateSubKey(sub, true))
            switch (type)
            {
                case "dword": k.SetValue(name, unchecked((int)(uint)Convert.ToInt64(value)), RegistryValueKind.DWord); break;
                case "qword": k.SetValue(name, Convert.ToInt64(value), RegistryValueKind.QWord); break;
                case "string": k.SetValue(name, value.ToString()!, RegistryValueKind.String); break;
                case "binary": k.SetValue(name, Convert.FromHexString(value.ToString()!), RegistryValueKind.Binary); break;
                default: throw new ArgumentException($"Tipo no admitido: {type}");
            }
    }

    // Inicio de un servicio: primero por registro (copia exacta); si la clave está protegida (p. ej. TrkWks en 26H2),
    // por el Administrador de servicios, que es quien tiene permiso de verdad.
    static void SvcStart(string svc, long start)
    {
        // el valor puede venir de tweaks-backup.json: solo los inicios normales de un servicio (nunca boot/system)
        if (start is < 2 or > 4) throw new InvalidOperationException($"Inicio no admitido: {start}");
        try { RegWrite($@"HKLM\SYSTEM\CurrentControlSet\Services\{svc}", "Start", "dword", start); }
        catch (UnauthorizedAccessException)
        {
            // como escribir «Start» en el registro: el retraso del inicio automático se deja como esté
            ServiceNative.SetStart(svc, start switch { 2 => "auto", 3 => "demand", _ => "disabled" }, keepDelay: true);
        }
    }

    static void RegDelete(string path, string name)
    {
        if (FixtureKey(path)) { RegistryFixture!.Remove(path + "\0" + name); RegistryFixture.TryAdd(path + "\0", (null, RegistryValueKind.Unknown)); return; }
        var (root, sub) = Split(path);
        using (root) using (var k = root.OpenSubKey(sub, true)) k?.DeleteValue(name, false);
    }

    /// <summary>¿Un valor guardado tiene forma válida? (tipo conocido y valor que se puede escribir tal cual).</summary>
    internal static bool ValidSnap(JsonNode? n)
    {
        if (n is not JsonObject s || s["existed"] is not JsonValue ev || !ev.TryGetValue<bool>(out var existed)) return false;
        if (!existed) return true;
        if ((string?)s["type"] is not { } type || (string?)s["value"] is not { } val || val.Length > 32_768) return false;
        return type switch
        {
            "dword" => uint.TryParse(val, out _) || int.TryParse(val, out _),
            "qword" => long.TryParse(val, out _),
            "binary" => val.Length % 2 == 0 && val.All(Uri.IsHexDigit),
            "string" or "ExpandString" => !val.Contains('\0'),
            "MultiString" => true,
            _ => false,
        };
    }

    /// <summary>¿Restaurar ese valor cambiaría algo? (si ya está igual, no se escribe nada).</summary>
    internal static bool WouldChange(string path, string name, JsonObject s)
    {
        try { return !JsonNode.DeepEquals(Snap(path, name), s); } catch { return true; }
    }

    /// <summary>Todos los valores guardados de una copia de ajuste tienen forma válida y el ajuste sigue en el catálogo.</summary>
    internal static string? CheckSnapshot(JsonObject it)
    {
        var id = (string?)it["id"];
        if (id is null || All().FirstOrDefault(x => x.Id == id) is not { } d) return "ese ajuste ya no está en el catálogo";
        if (it["saved"] is not JsonObject saved) return "falta lo guardado";
        if (saved.Count > 200) return "demasiados valores";
        foreach (var (k, v) in saved)
        {
            if (k is "createdPlan") { if (v is not null && !Guid.TryParse((string?)v, out _)) return "plan de energía no válido"; continue; }
            // Capture() siempre guarda la hora de la copia en «at»: es solo un texto, no se escribe en ningún sitio al restaurar.
            if (k is "at") { if (v is not JsonValue av || !av.TryGetValue<string>(out var at) || at.Length > 40 || at.Any(char.IsControl)) return "hora de la copia no válida"; continue; }
            if (v is not JsonObject o) return $"valor {k} no válido";
            // registro: {existed,type,value}; servicio: {start,delayed}; kv: {kvOld}; tarea: {enabled}; energía: {scheme,ac}; especiales: {on|active}
            if (o["existed"] is not null && !ValidSnap(o)) return $"valor {k} no válido";
            if (o["start"] is { } st && (!ValidSnap(st) || ((string?)st["type"] is { } t && t != "dword") || ((string?)st["value"] is { } sv && !(int.TryParse(sv, out var n) && n is >= 2 and <= 4) && (bool?)st["existed"] == true)))
                return $"arranque de servicio {k} no válido";
            if (o["delayed"] is { } dl && !ValidSnap(dl)) return $"arranque diferido {k} no válido";
            if (o["kvOld"] is JsonValue kv && (!kv.TryGetValue<string>(out var ks) || ks.Length > 256 || ks.Any(c => char.IsControl(c) || c is ';' or '='))) return $"valor {k} no válido";
            if (o["scheme"] is { } sc && !Guid.TryParse((string?)sc, out _)) return "plan de energía no válido";
            if (o["active"] is { } ac && !Guid.TryParse((string?)ac, out _)) return "plan de energía no válido";
            if (o["mice"] is { } mi && (mi is not JsonObject mo || mo.Any(m => string.IsNullOrWhiteSpace(m.Key)
                || m.Value is not JsonValue mv || !mv.TryGetValue<bool>(out var enabled) || !enabled))) return "permisos de ratones no válidos";
            if (o["ifaces"] is { } fi)
            {
                if (fi is not JsonObject fo || fo.Count > 64) return "tarjetas de red no válidas";
                foreach (var (ifn, ifv) in fo)
                    if (!NetbtRx.IsMatch(ifn) || !ValidSnap(ifv) || ((string?)ifv!["type"] is { } ft && ft != "dword")) return "valor de NetBIOS no válido";
            }
        }
        if (it["orig"] is { } orig and not JsonObject) return "copia original no válida";
        return null;
    }

    static JsonObject Snap(string path, string name)
    {
        var (v, kind) = RegRead(path, name);
        if (v is null) return new JsonObject { ["existed"] = false };
        var type = kind switch { RegistryValueKind.DWord => "dword", RegistryValueKind.QWord => "qword", RegistryValueKind.Binary => "binary", _ => "string" };
        string val = v switch { int n => ((uint)n).ToString(), long n => n.ToString(), byte[] b => Convert.ToHexString(b), _ => v.ToString()! };
        // REG_EXPAND_SZ y REG_MULTI_SZ: se guardan tal cual para no perder el tipo
        if (kind is RegistryValueKind.ExpandString or RegistryValueKind.MultiString)
            return new JsonObject { ["existed"] = true, ["type"] = kind.ToString(), ["value"] = v is string[] a ? string.Join("\0", a) : val };
        return new JsonObject { ["existed"] = true, ["type"] = type, ["value"] = val };
    }

    static void Restore(string path, string name, JsonObject s)
    {
        // si ya está como estaba no se escribe: algunas claves (p. ej. servicios protegidos) niegan la escritura aunque no cambie nada
        if (JsonNode.DeepEquals(Snap(path, name), s)) return;
        if ((bool?)s["existed"] != true) { RegDelete(path, name); return; }
        var type = (string)s["type"]!; var val = (string)s["value"]!;
        if (type is "ExpandString" or "MultiString")
        {
            var (root, sub) = Split(path);
            using (root) using (var k = root.CreateSubKey(sub, true))
                k.SetValue(name, type == "MultiString" ? val.Split('\0') : val, type == "MultiString" ? RegistryValueKind.MultiString : RegistryValueKind.ExpandString);
            return;
        }
        RegWrite(path, name, type, type is "dword" or "qword" ? long.Parse(val) : val);
    }

    // ---------- listas «clave=valor;» (p. ej. DirectXUserGlobalSettings) ----------
    // Se cambia una sola clave y se respetan las demás: escribir la cadena entera borraría lo que puso Windows u otra app.
    static List<(string k, string v)> KvParse(string? s) => (s ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries)
        .Select(p => p.Split('=', 2)).Where(p => p[0].Trim().Length > 0).Select(p => (p[0].Trim(), p.Length > 1 ? p[1].Trim() : "")).ToList();

    internal static string? KvGet(string? s, string key) =>
        KvParse(s).Where(p => p.k.Equals(key, StringComparison.OrdinalIgnoreCase)).Select(p => p.v).Cast<string?>().FirstOrDefault();

    internal static string KvSet(string? s, string key, string? value)
    {
        var list = KvParse(s);
        var i = list.FindIndex(p => p.k.Equals(key, StringComparison.OrdinalIgnoreCase));
        if (value is null) { if (i >= 0) list.RemoveAt(i); }
        else if (i >= 0) list[i] = (list[i].k, value);
        else list.Add((key, value));
        return string.Concat(list.Select(p => $"{p.k}={p.v};"));
    }

    static void KvWrite(string path, string name, string key, string? value)
    {
        var cur = RegRead(path, name).value as string;
        var next = KvSet(cur, key, value);
        if (next.Length == 0) RegDelete(path, name); else RegWrite(path, name, "string", next);
    }

    static object Target(JsonObject op)
    {
        var v = op["value"]!;
        if (v.GetValueKind() == JsonValueKind.String && (string)v! == "$ramKB")
            return (long)Math.Round(Memory.Status().TotalGb * 1024 * 1024);
        return v.GetValueKind() == JsonValueKind.Number ? (object)(long)v : (string)v!;
    }

    static bool Same(object cur, object target) => (cur, target) switch
    {
        (int c, long t) => (uint)c == (uint)t,
        (long c, long t) => c == t,
        (byte[] c, string t) => Convert.ToHexString(c).Equals(t, StringComparison.OrdinalIgnoreCase),
        (string c, string t) => c == t,
        (string c, long t) => c == t.ToString(),
        _ => false,
    };

    // ---------- tareas, energía, arranque ----------
    static dynamic? Task(string path)
    {
        try
        {
            dynamic svc = Activator.CreateInstance(Type.GetTypeFromProgID("Schedule.Service")!)!;
            svc.Connect();
            var i = path.LastIndexOf('\\');
            return svc.GetFolder(i <= 0 ? "\\" : path[..i]).GetTask(path[(i + 1)..]);
        }
        catch { return null; }
    }

    static string ActiveScheme() => Active()?.ToString() ?? "";
    // Lo que importa del plan no es el nombre: es que el procesador no baje del 100 % enchufado.
    // Así cuentan Alto rendimiento, Máximo rendimiento y los planes propios (de la placa o de otro programa).
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr guid);
    [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, ref Guid scheme, ref Guid sub, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerWriteACValueIndex(IntPtr root, ref Guid scheme, ref Guid sub, ref Guid setting, uint value);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);

    /// <summary>Valor enchufado de un ajuste del plan activo. «power»: "subgrupo/ajuste".</summary>
    static uint FixturePower = 1800;
    static uint? PowerAc(JsonObject op)
    {
        if (RegistryFixture is not null) return FixturePower;
        if (Active() is not { } g) return null;
        var p = ((string)op["power"]!).Split('/');
        Guid sub = new(p[0]), set = new(p[1]);
        return PowerReadACValueIndex(IntPtr.Zero, ref g, ref sub, ref set, out var v) == 0 ? v : null;
    }
    static void PowerSetAc(Guid scheme, JsonObject op, uint value)
    {
        if (RegistryFixture is not null) { FixturePower = value; return; }
        var p = ((string)op["power"]!).Split('/');
        Guid sub = new(p[0]), set = new(p[1]);
        var r = PowerWriteACValueIndex(IntPtr.Zero, ref scheme, ref sub, ref set, value);
        if (r != 0) throw new Exception("Windows no dejó cambiar el plan de energía.");
        // el cambio no cuenta hasta que el plan se vuelve a activar
        if (Active() is { } a && a == scheme) PowerSetActiveScheme(IntPtr.Zero, ref scheme);
    }
    [DllImport("powrprof.dll", CharSet = CharSet.Unicode)] static extern uint PowerReadFriendlyName(IntPtr root, ref Guid scheme, IntPtr sub, IntPtr setting, byte[]? buf, ref uint size);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
    static Guid? Active()
    {
        if (RegistryFixture is not null) return Guid.Parse("00000000-0000-0000-0000-000000000001");
        if (PowerGetActiveScheme(IntPtr.Zero, out var p) != 0) return null;
        try { return Marshal.PtrToStructure<Guid>(p); } finally { LocalFree(p); }
    }
    // Windows 11: Configuración > Energía > «Modo de energía». Con el plan Equilibrado, «Máximo rendimiento» es una capa
    // encima del plan (no cambia el plan ni su mínimo de procesador). Quien lo pone ahí lo tiene «encendido».
    [DllImport("powrprof.dll")] static extern uint PowerGetEffectiveOverlayScheme(out Guid overlay);
    internal static readonly Guid BestPerformanceOverlay = new("ded574b5-45a0-4f42-8737-46345c09c238");
    /// <summary>Modo de energía que Windows usa ahora encima del plan (null si este Windows no lo tiene o no lo dice).</summary>
    internal static Guid? Overlay()
    {
        if (RegistryFixture is not null) return null;
        try { return PowerGetEffectiveOverlayScheme(out var g) == 0 ? g : null; } catch { return null; }
    }
    /// <summary>¿Cuenta como plan a tope? Mínimo del procesador al 100 % enchufado, o el modo «Máximo rendimiento» de Windows.</summary>
    internal static bool? PlanFast(bool? cpuAwake, Guid? overlay) => cpuAwake == true || overlay == BestPerformanceOverlay ? true : cpuAwake;

    static bool? CpuAwake() => PlanFast(CpuMin100(), Overlay());
    internal static bool? CpuMin100()
    {
        if (Active() is not { } g) return null;
        Guid sub = new("54533251-82be-4824-96c1-47b60b740d00"), min = new("893dee8e-2bef-41e0-89c6-b55d0929964c");
        return PowerReadACValueIndex(IntPtr.Zero, ref g, ref sub, ref min, out var v) == 0 ? v >= 100 : null;
    }
    /// <summary>Nombre del plan activo tal como lo muestra Windows («Equilibrado», «Alto rendimiento», …).</summary>
    public static string? PlanName()
    {
        if (Active() is not { } g) return null;
        uint n = 0; PowerReadFriendlyName(IntPtr.Zero, ref g, IntPtr.Zero, IntPtr.Zero, null, ref n);
        if (n == 0) return null;
        var b = new byte[n];
        return PowerReadFriendlyName(IntPtr.Zero, ref g, IntPtr.Zero, IntPtr.Zero, b, ref n) == 0 ? System.Text.Encoding.Unicode.GetString(b).TrimEnd('\0') : null;
    }
    static readonly Regex VigiaName = new(@"^\s*Vig.a\s*$", RegexOptions.IgnoreCase);
    /// <summary>El plan «Vigia» existe en este PC pero Windows está usando otro (otro programa, el fabricante o la persona lo cambió).</summary>
    internal static bool VigiaPlanInactive() => FindVigia() is { } vg && Active() is { } a && a != vg;
    static Guid? FindVigia() => PowerNative.Schemes().Select(g => (Guid?)g).FirstOrDefault(g => PowerNative.Name(g!.Value) is { } n && VigiaName.IsMatch(n));

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageTimeoutW")]
    static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, UIntPtr wParam, string lParam, uint flags, uint timeout, out UIntPtr result);

    /// <summary>Qué avisos de cambio necesita Windows para pintar al momento lo escrito en el registro: sin «TraySettings» la barra
    /// de tareas sigue enseñando los nombres de las ventanas aunque «Solo iconos» ya esté guardado (comprobado en Windows 11 26300).</summary>
    internal static string[] ShellAreas(IEnumerable<string> regPaths)
    {
        var regs = regPaths.ToList();
        var areas = new List<string>();
        if (regs.Any(r => r.Contains(@"\Explorer\Advanced", StringComparison.OrdinalIgnoreCase) || r.Contains(@"\Search", StringComparison.OrdinalIgnoreCase)))
            areas.Add("TraySettings");
        if (regs.Any(r => r.Contains(@"\Themes\Personalize", StringComparison.OrdinalIgnoreCase) || r.Contains(@"\DWM", StringComparison.OrdinalIgnoreCase)))
            areas.Add("ImmersiveColorSet");
        return areas.ToArray();
    }

    /// <summary>WM_SETTINGCHANGE a todas las ventanas (lo mismo que hace Configuración de Windows). No reinicia el Explorador
    /// ni le inyecta nada; si una ventana no contesta en 3 s se sigue sin ella.</summary>
    static void ShellNotify(IEnumerable<Def> changed)
    {
        if (CatalogOverride is not null) return;
        foreach (var a in ShellAreas(changed.SelectMany(d => d.Ops).Select(o => (string?)o?["reg"] ?? "")))
            try { SendMessageTimeout((IntPtr)0xffff, 0x001A, UIntPtr.Zero, a, 0x0002 /* SMTO_ABORTIFHUNG */, 3000, out _); } catch { }
    }

    [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint action, uint param, int[] vparam, uint winIni);
    [DllImport("user32.dll", SetLastError = true, EntryPoint = "SystemParametersInfoW")] static extern bool SystemParametersInfoPtr(uint action, uint param, IntPtr vparam, uint winIni);
    /// <summary>Aplica al momento, sin cerrar sesión, lo que Vigia cambia en el registro del ratón y el teclado: aceleración,
    /// velocidad del puntero, repetición de teclas, espera de menús y del ratón quieto, y el atajo para cambiar de idioma.
    /// Lee los valores ya escritos (o los de antes, al deshacer); si falta alguno, ese no se toca.</summary>
    static void MouseRefresh()
    {
        int? Get(string key, string n) => int.TryParse(RegRead(key, n).value?.ToString(), out var v) ? v : null;
        const string M = @"HKCU\Control Panel\Mouse", K = @"HKCU\Control Panel\Keyboard", D = @"HKCU\Control Panel\Desktop";
        int R(string n) => Get(M, n) ?? 0;
        SystemParametersInfo(0x0004 /* SPI_SETMOUSE */, 0, [R("MouseThreshold1"), R("MouseThreshold2"), R("MouseSpeed")], 0x3);
        if (Get(M, "MouseSensitivity") is int ms and >= 1 and <= 20) SystemParametersInfoPtr(0x0071 /* SPI_SETMOUSESPEED */, 0, (IntPtr)ms, 0x3);
        if (Get(K, "KeyboardDelay") is int kd and >= 0 and <= 3) SystemParametersInfoPtr(0x0017 /* SPI_SETKEYBOARDDELAY */, (uint)kd, IntPtr.Zero, 0x3);
        if (Get(K, "KeyboardSpeed") is int ks and >= 0 and <= 31) SystemParametersInfoPtr(0x000B /* SPI_SETKEYBOARDSPEED */, (uint)ks, IntPtr.Zero, 0x3);
        if (Get(D, "MenuShowDelay") is int md and >= 0 and <= 4000) SystemParametersInfoPtr(0x006B /* SPI_SETMENUSHOWDELAY */, (uint)md, IntPtr.Zero, 0x3);
        if (Get(M, "MouseHoverTime") is int mh and >= 10 and <= 4000) SystemParametersInfoPtr(0x0067 /* SPI_SETMOUSEHOVERTIME */, (uint)mh, IntPtr.Zero, 0x3);
        SystemParametersInfoPtr(0x005B /* SPI_SETLANGTOGGLE: vuelve a leer Keyboard Layout\Toggle */, 0, IntPtr.Zero, 0x3);
    }

    /// <summary>Ruta fija de un programa de Windows. Con el nombre suelto, Windows lo busca primero en la carpeta del
    /// .exe y en la carpeta actual: un «schtasks.exe» puesto al lado correría con nuestros permisos.</summary>
    internal static string Sys(string file)
    {
        if (file.IndexOfAny(['\\', '/', ':']) >= 0) return file;
        var f = file.ToLowerInvariant();
        return f switch
        {
            "powershell.exe" => Path.Combine(Environment.SystemDirectory, "WindowsPowerShell", "v1.0", "powershell.exe"),
            "explorer.exe" => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"),
            _ => Path.Combine(Environment.SystemDirectory, file),
        };
    }

    internal static (int exit, string output) Run(string file, string args)
    {
        var psi = new ProcessStartInfo(Sys(file), args) { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false, CreateNoWindow = true };
        using var p = Process.Start(psi)!;
        var so = p.StandardOutput.ReadToEndAsync(); var se = p.StandardError.ReadToEndAsync();
        if (!p.WaitForExit(60000)) { try { p.Kill(true); } catch { } return (-1, "tardó más de 60 s"); }
        System.Threading.Tasks.Task.WaitAll([so, se], 5000);
        return (p.ExitCode, (so.IsCompleted ? so.Result : "") + (se.IsCompleted ? se.Result : ""));
    }

    static void Must((int exit, string output) r, string what)
    {
        if (r.exit != 0) throw new Exception($"No se pudo {what}: {r.output.Trim()}");
    }

    // ---------- copia y registro ----------
    static JsonObject LoadBackup()
    {
        JsonObject bk;
        try { bk = JsonNode.Parse(File.ReadAllText(BackupPath))!.AsObject(); } catch { return new JsonObject(); }
        Migrate(bk);
        return bk;
    }

    /// <summary>Valores que cambiaron de ajuste al separar uno en dos: (ajuste viejo, operación) → (ajuste nuevo, operación).
    /// Así quien aplicó la versión vieja puede revertir las dos partes por separado.</summary>
    internal static readonly (string From, int I, string To, int J)[] Moved =
    [
        ("activity-off", 3, "location-off", 0), ("activity-off", 4, "location-off", 1),
        ("update-control", 1, "wu-drivers-off", 0),
    ];

    internal static bool Migrate(JsonObject bk)
    {
        var changed = false;
        foreach (var (from, i, to, j) in Moved)
        {
            if (bk[from] is not JsonObject old || old[i.ToString()] is not JsonNode v) continue;
            old.Remove(i.ToString());
            if (bk[to] is not JsonObject nu) bk[to] = nu = new JsonObject { ["at"] = (string?)old["at"] };
            if (!nu.ContainsKey(j.ToString())) nu[j.ToString()] = v;
            changed = true;
        }
        return changed;
    }

    static void SaveBackup(JsonObject o)
    {
        Directory.CreateDirectory(Settings.Dir);
        var tmp = BackupPath + ".tmp";
        File.WriteAllText(tmp, o.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        File.Move(tmp, BackupPath, true);   // escritura atómica: nunca queda una copia a medias
    }

    static void Log(string line)
    {
        try { Directory.CreateDirectory(Settings.Dir); File.AppendAllText(LogPath, $"{DateTime.Now:s} {line}{Environment.NewLine}"); } catch { }
    }

    // ---------- autoprueba ----------
    /// <summary>Revisa el catálogo de verdad: estados válidos, retirados en «deprecated», fuentes oficiales con HTTPS y
    /// que el modo simple no proponga nada experimental ni retirado.</summary>
    public static string CatalogSelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var all = All().ToList();
        Check(all.Count > 0 && all.Select(d => d.Id).Distinct().Count() == all.Count, $"catálogo: {all.Count} ajustes sin ids repetidos");
        Check(all.All(d => Statuses.Contains(d.Status)), "todos con un estado válido");
        // la barra con solo iconos: el registro solo no basta, Explorer necesita el aviso «TraySettings» para repintarse
        Check(ShellAreas([@"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced"]).SequenceEqual(["TraySettings"]), "barra de tareas: avisa a Explorer (TraySettings)");
        Check(ShellAreas([@"HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl"]).Length == 0, "lo que no es la barra no manda avisos");
        // «La mejor configuración»: los de aspecto que entran existen, son de riesgo bajo, sin reinicio y de Personalizar
        Check(BestVisible.All(id => all.FirstOrDefault(d => d.Id == id) is { Retired: false, Risk: "bajo", Reboot: false, Group: "Personalizar" } bd && SafeForBatch(bd)),
            "mejor configuración: los de aspecto existen, bajos, sin reinicio, de Personalizar y entran en el botón");
        Check(BestVisible.Contains("taskbar-icons"), "mejor configuración incluye la barra con solo iconos");
        Check(BestVisible.Contains("taskbar-translucent") && all.First(d => d.Id == "transparency-off") is var to && !SafeForBatch(to),
            "mejor configuración: barra translúcida dentro; «Quitar la transparencia» nunca entra en el botón");
        Check(ShellAreas([@"HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"]).SequenceEqual(["ImmersiveColorSet"]),
            "transparencia y color de la barra: avisa a Windows (ImmersiveColorSet)");
        Check(Opposites.All(p => all.Any(d => d.Id == p.A) && all.Any(d => d.Id == p.B)), "opuestos: todos existen en el catálogo");
        {
            // Vigia no lanza powercfg.exe, sc.exe ni «cmd /c mklink»: se miran los textos que lleva el ejecutable (al revés, para no llevarlos dentro)
            using var fsx = File.OpenRead(typeof(Tweaks).Assembly.Location);
            using var pex = new System.Reflection.PortableExecutable.PEReader(fsx);
            var mdx = System.Reflection.Metadata.PEReaderExtensions.GetMetadataReader(pex);
            string Rev(string x) => new(x.Reverse().ToArray());
            var exes = new List<string>();
            var uhx = System.Reflection.Metadata.Ecma335.MetadataTokens.UserStringHandle(1);
            for (int n = 0; n < 200000 && !uhx.IsNil; n++, uhx = System.Reflection.Metadata.Ecma335.MetadataReaderExtensions.GetNextHandle(mdx, uhx))
            {
                var str = mdx.GetUserString(uhx);
                if (str.Contains(Rev("exe.gfcrewop"), StringComparison.OrdinalIgnoreCase) || str.Contains(Rev("knilkm"), StringComparison.OrdinalIgnoreCase)
                    || str.Equals(Rev("exe.cs"), StringComparison.OrdinalIgnoreCase) || str.Contains(Rev(" =trats "), StringComparison.Ordinal))
                    exes.Add(str.Length > 60 ? str[..60] : str);
            }
            Check(exes.Count == 0, "planes de energía, hibernación, servicios y enlaces con funciones de Windows: sin lanzar sus consolas" + (exes.Count > 0 ? ": " + string.Join(" | ", exes) : ""));
        }
        {
            // lectura real con las funciones nuevas (no cambia nada): el plan activo está en la lista y tiene nombre
            var act = PowerNative.Active(); var list = PowerNative.Schemes();
            Check(act is { } ag && list.Contains(ag) && PowerNative.Name(ag) is { Length: > 0 } && list.Count >= 1,
                  $"planes de energía leídos con powrprof: {list.Count} planes, activo «{(act is { } a2 ? PowerNative.Name(a2) : "?")}»");
            Check(VigiaName.IsMatch("Vigia") && VigiaName.IsMatch("Vigía") && !VigiaName.IsMatch("Vigia 2") && !VigiaName.IsMatch("Equilibrado"), "el plan «Vigia» se reconoce por su nombre");
        }
        Check(all.All(d => d.Protect is null || d.Protect.Length > 0 && d.Protect.All(z => Protections.Zones.Any(x => x.Id == z)))
              && new[] { "power-ultimate", "hibernate-off", "usb-suspend-off", "pcie-aspm-off" }.All(id => all.First(d => d.Id == id).Protect?.Contains("laptop") == true)
              && new[] { "update-control", "wu-drivers-off" }.All(id => all.First(d => d.Id == id).Protect?.Contains("update") == true)
              && all.First(d => d.Id == "print-off") is { Protect: null },
              $"protecciones: zonas conocidas; energía y actualizaciones marcadas; la impresora es un ajuste normal ({all.Count(d => d.Protect is not null)} ajustes)");
        Check(all.Where(d => d.Alt is not null).All(d => d.Alt!.Count > 0 && d.Alt.All(s => s is JsonArray { Count: > 0 } a
                  && a.All(op => op?["reg"] is not null && op["name"] is not null && op["value"] is not null && op["delete"] is null))),
              $"equivalentes («alt») solo de registro y con valor ({all.Count(d => d.Alt is not null)} ajustes)");
        Check(typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json") is not null && !File.Exists(Path.Combine(AppContext.BaseDirectory, "tweaks.json")),
            "catálogo dentro del ejecutable, sin tweaks.json suelto"); 
        Check(all.Where(d => d.Retired).All(d => d.Status == "deprecated"), $"retirados en «deprecated» ({all.Count(d => d.Retired)})");
        Check(all.All(d => d.Source.Length == 0 || Support.IsSourceAllowed(d.Source)), $"fuentes oficiales con HTTPS ({all.Count(d => d.Source.Length > 0)})");
        var plan = Simple.Build(new Simple.Answers(Games: true, Laptop: false, Privacy: true)).Stages.SelectMany(s => s.Tweaks).ToList();
        var bad = plan.Where(id => all.FirstOrDefault(d => d.Id == id) is not { Retired: false, Status: "recommended" or "optional" }).ToList();
        Check(bad.Count == 0, $"modo simple sin experimentales ni retirados ({plan.Count} propuestos{(bad.Count > 0 ? ": " + string.Join(", ", bad) : "")})");
        foreach (var id in (string[])["responsiveness", "services-unused", "svchost-split", "power-ultimate", "wer-off", "hibernate-off", "mmcss-games", "update-control"])
            Check(!plan.Contains(id), $"modo simple no propone {id}");
        Check(Simple.Build(new Simple.Answers()).Stages.First(s => s.Id == "apps").Apps.Count == 0 && Simple.Build(new Simple.Answers(Xbox: false, RemoveApps: [])).Stages.First(s => s.Id == "apps").Apps.Count == 0
            && Simple.Build(new Simple.Answers(RemoveApps: ["Microsoft.GamingApp", "Microsoft.XboxGamingOverlay"])).Stages.First(s => s.Id == "apps").Apps.Count == 0,
            "modo simple: sin lista no quita apps, y nunca las de Xbox");
        // privacidad nueva: solo las que Microsoft documenta con clave y valor; nunca solas (modo simple / «Aplicar todo»)
        string[] priv = ["privacy-tailored-experiences-off", "privacy-online-speech-off", "privacy-clipboard-history-off", "privacy-clipboard-sync-off", "privacy-cloud-search-off", "privacy-settings-sync-off"];
        var pdefs = all.Where(d => priv.Contains(d.Id)).ToList();
        Check(pdefs.Count == priv.Length && pdefs.All(d => d.Ask is { Length: > 0 } && d.Policy && d.Editions == "pro" && d.Risk == "bajo" && d.Status == "optional"
                && d.Source.StartsWith("https://learn.microsoft.com/") && d.Ops.All(o => ((string?)o!["reg"] ?? "").Contains(@"\Policies\Microsoft\", StringComparison.OrdinalIgnoreCase))),
            $"privacidad nueva: {pdefs.Count} directivas con aviso, fuente de Microsoft y solo claves de directiva");
        Check(!all.Any(d => d.Id.StartsWith("privacy-handwriting")), "escritura a mano: fuera hasta que Microsoft documente clave y valor");
        Check(!plan.Any(id => all.FirstOrDefault(d => d.Id == id)?.Ask is not null), "modo simple no propone nada que pida confirmar sus consecuencias");
        // modo simple = todo Ajustes en Sí / No: lo recomendado marcado «Sí» y lo demás «No» de entrada
        var sp = Simple.Build(new Simple.Answers(Games: true, Laptop: false, Privacy: true));
        var spOpen = List().Where(t => t.Blocked is null && t.Status is not ("deprecated" or "unsupported") && t.State is not ("applied" or "na")).Select(t => t.Id).ToHashSet();
        var spCh = sp.Choices ?? [];
        Check(spCh.Select(c => c.Id).ToHashSet().SetEquals(spOpen) && spCh.All(c => c.On == plan.Contains(c.Id)),
            $"modo simple pregunta por todo Ajustes ({spCh.Count}) y marca «Sí» justo lo recomendado ({spCh.Count(c => c.On)})");
        if (spCh.FirstOrDefault(c => !c.On) is { } offc)
        {
            var withX = Simple.Build(new Simple.Answers(Games: true, Laptop: false, Privacy: true, Extra: [offc.Id, "services-unused", "no-existe"])).Stages.SelectMany(s => s.Tweaks).ToList();
            Check(withX.Contains(offc.Id) && !withX.Contains("services-unused") && !withX.Contains("no-existe"), $"decir «Sí» a {offc.Id} lo añade; lo retirado o inventado, nunca");
        }
        else Check(true, "modo simple: no queda nada fuera de lo recomendado");
        string OpsOf(string id) => all.FirstOrDefault(d => d.Id == id)?.Ops.ToJsonString() ?? "";
        Check(all.First(d => d.Id == "game-mode").Ops.All(o => (long?)o!["absent"] == 1), "modo juego: sin valor en el registro cuenta como encendido (así viene Windows)");
        // Windows 11 solo usa AutoGameModeEnabled (el interruptor de Configuración); AllowAutoGameMode es de Windows 10 1703.
        // Con AllowAutoGameMode=0 de algún programa viejo, Configuración dice «Activado» y Vigia no debe decir «Apagado».
        Check(all.First(d => d.Id == "game-mode").Alt is { Count: 1 } gma && gma[0] is JsonArray { Count: 1 } gms && gms[0] is JsonObject gmo
              && (string?)gmo["name"] == "AutoGameModeEnabled" && (long?)gmo["absent"] == 1,
            "modo juego: con el interruptor de Configuración encendido cuenta como puesto aunque quede AllowAutoGameMode=0");
        // Vigia corre como administrador: si la cuenta del escritorio es estándar, HKCU sería el de la cuenta que puso la contraseña.
        const string meSid = "S-1-5-21-1-2-3-500", deskSid = "S-1-5-21-1-2-3-1001";
        Check(HiveFor(meSid, deskSid, _ => true) == deskSid, "tu usuario: con Vigia abierta con otra cuenta de administrador, se lee el registro de quien usa el PC");
        Check(HiveFor(meSid, meSid, _ => true) is null && HiveFor(meSid, null, _ => true) is null && HiveFor(meSid, deskSid, _ => false) is null
              && HiveFor(meSid, "S-1-5-18", _ => true) is null,
            "tu usuario: misma cuenta, sin sesión, registro sin cargar o cuenta de sistema → HKCU de siempre");
        const string workSid = "S-1-12-1-11-22-33-44";
        Check(HiveFor(meSid, workSid, _ => true) == workSid && HiveFor(meSid, workSid, _ => false) is null && HiveFor(meSid, "S-1-12-2-1", _ => true) is null,
            "tu usuario: con cuenta de trabajo o escuela también se lee el registro de quien usa el PC");
        Check(HiveNote(meSid, meSid, null) == "Registro leído: el de tu cuenta." && HiveNote(meSid, deskSid, deskSid).Contains("otra cuenta de administrador")
              && HiveNote(meSid, deskSid, null).Contains("puede no ser lo tuyo") && HiveNote(meSid, null, null).Contains("no se pudo saber")
              && !new[] { HiveNote(meSid, deskSid, deskSid), HiveNote(meSid, deskSid, null) }.Any(x => x.Contains("S-1-")),
            "lo leído: dice de qué cuenta es el registro, sin identificadores");
        var gmEv = Evidence("game-mode");
        Check(gmEv.Count == 4 && gmEv[0].StartsWith("AutoGameModeEnabled") && gmEv[1].StartsWith("AllowAutoGameMode") && gmEv[2].StartsWith("Registro leído:")
              && gmEv[3].StartsWith("Vigia ") && gmEv[3].Contains("Windows") && Evidence("no-existe").Count == 0,
            "lo leído del modo juego: los dos valores una vez cada uno, de qué cuenta y con qué versión");
        Check(PlanFast(false, BestPerformanceOverlay) == true && PlanFast(false, Guid.Empty) == false && PlanFast(true, null) == true && PlanFast(null, null) is null,
            "plan de energía: el modo «Máximo rendimiento» de Windows cuenta como puesto");
        HiveTest = deskSid;
        try
        {
            var (hr, hs) = Split(@"HKCU\Software\Microsoft\GameBar");
            var (lr, ls) = Split(@"HKLM\SOFTWARE\Microsoft");
            Check(hr.Name == "HKEY_USERS" && hs == deskSid + @"\Software\Microsoft\GameBar" && lr.Name == "HKEY_LOCAL_MACHINE" && ls == @"SOFTWARE\Microsoft",
                "tu usuario: lo de «tu usuario» (modo juego incluido) se lee y se cambia en el registro de quien usa el PC");
            hr.Dispose(); lr.Dispose();
        }
        finally { HiveTest = null; }
        Check(!OpsOf("activity-off").Contains("location") && !OpsOf("activity-off").Contains("lfsvc") && OpsOf("location-off").Contains("lfsvc"), "historial de actividad no apaga la ubicación (va aparte)");
        Check(!OpsOf("update-control").Contains("ExcludeWUDrivers") && OpsOf("wu-drivers-off").Contains("ExcludeWUDrivers"), "reinicios y drivers de Windows Update por separado");
        Check(!plan.Contains("location-off") && !plan.Contains("wu-drivers-off") && !plan.Contains("gpu-high"), "ubicación, drivers y GPU nunca en el modo simple");
        Check(all.Where(d => !d.Retired).All(d => !System.Text.RegularExpressions.Regex.IsMatch(d.Detail + d.Title, @"\b(NVIDIA|Ryzen|Intel|Radeon)\b") || d.Id == "nvidia-telemetry"), "textos sin dar por hecho una marca de hardware");
        // «Volver a como estaba»: la copia que hace Vigia de verdad (con su hora en «at») tiene que pasar el control de copias.
        var savedMouseWake = MouseWakeOverride;
        List<(string Id, string? why)> badCap;
        try {
            MouseWakeOverride = () => new Dictionary<string, bool>(); // fixture: WMI de wake requiere permisos en algunos equipos
            badCap = all.Where(d => !d.Retired).Select(d => (d.Id, why: CheckSnapshot(new JsonObject { ["id"] = d.Id, ["saved"] = Capture(d) }))).Where(x => x.why is not null).ToList();
        } finally { MouseWakeOverride = savedMouseWake; }
        Check(badCap.Count == 0, $"copias reales de los ajustes se pueden restaurar{(badCap.Count > 0 ? ": " + string.Join("; ", badCap.Take(3).Select(x => x.Id + " " + x.why)) : "")}");
        Check(CheckSnapshot(new JsonObject { ["id"] = all[0].Id, ["saved"] = new JsonObject { ["at"] = new JsonObject() } }) is not null, "copias: «at» que no es texto se rechaza");
        var old = JsonNode.Parse("""{"activity-off":{"at":"x","0":{"a":1},"3":{"loc":1},"4":{"svc":1}},"update-control":{"0":{"r":1},"1":{"d":1}}}""")!.AsObject();
        Check(Migrate(old) && old["activity-off"]!.AsObject().Count == 2 && old["location-off"]?["0"]?["loc"] is not null && old["location-off"]?["1"]?["svc"] is not null
              && old["wu-drivers-off"]?["0"]?["d"] is not null && old["update-control"]!.AsObject().ContainsKey("0") && !Migrate(old),
            "copias viejas: ubicación y drivers pasan a su ajuste nuevo, y siguen pudiéndose revertir");
        return string.Join(Environment.NewLine, log);
    }

    /// <summary>Prueba el motor con registro y energía en memoria: aplicar y revertir deben dejar el fixture igual.</summary>
    public static string SelfTest()
    {
        const string K = @"HKCU\Software\Vigia\SelfTest";
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var realBackup = File.Exists(BackupPath) ? File.ReadAllText(BackupPath) : null;
        RegistryFixture = new(StringComparer.OrdinalIgnoreCase);
        try
        {
            RegDelete(K, "nuevo"); RegWrite(K, "existente", "dword", 7L); RegWrite(K, "texto", "string", "original"); RegWrite(K, "borrar", "dword", 1L);
            RegWrite(K, "lista", "string", "SwapEffectUpgradeEnable=1;VRROptimizeEnable=0;");
            CatalogOverride = () => [JsonNode.Parse($$"""
                {"id":"st","group":"t","title":"t","detail":"t","tested":true,"ops":[
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"nuevo","type":"dword","value":4294967295},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"existente","type":"dword","value":0},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"texto","type":"string","value":"cambiado"},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"borrar","delete":true},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"lista","kv":"GpuPreference","value":"2"},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"lista","kv":"VRROptimizeEnable","value":"1"},
                  {"svc":"VigiaServicioQueNoExiste","start":4}]}
                """)!.AsObject()];
            var stEv = Evidence("st");
            Check(stEv.Count == 6 && stEv[0] == "nuevo: no existe." && stEv[1] == "existente = 7 (puesto sería 0)." && stEv[2] == "texto = original (puesto sería cambiado)."
                  && stEv[3] == "borrar = 1 (puesto sería que no exista)." && stEv[4].StartsWith("Registro leído:") && stEv[5].StartsWith("Vigia "),
                "lo leído: cada valor con lo que hay y lo que sería puesto; sin la lista ni el servicio");
            Check(List()[0].State == "off", "estado inicial = off");
            var a = Apply(["st"]);
            Check(a.Ok && a.Results[0].State == "applied", $"aplicar -> {a.Results[0].State} {a.Results[0].Error}");
            Check(RegRead(K, "nuevo").value is int n && (uint)n == 0xFFFFFFFF, "dword 0xFFFFFFFF escrito");
            Check(RegRead(K, "borrar").value is null, "valor borrado");
            Check((string?)RegRead(K, "lista").value == "SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;GpuPreference=2;", $"lista: cambia una clave y respeta las demás ({RegRead(K, "lista").value})");
            var a2 = Apply(["st"]);
            Check(a2.Ok, "aplicar dos veces no pisa la copia original");
            var r = Revert(["st"]);
            Check(r.Ok && r.Results[0].State == "off", $"revertir -> {r.Results[0].State}");
            Check(RegRead(K, "nuevo").value is null, "valor nuevo eliminado al revertir");
            Check(RegRead(K, "existente").value is 7, "dword original restaurado (7)");
            Check((string?)RegRead(K, "texto").value == "original", "texto original restaurado");
            Check(RegRead(K, "borrar").value is 1, "valor borrado vuelve a existir");
            Check((string?)RegRead(K, "lista").value == "SwapEffectUpgradeEnable=1;VRROptimizeEnable=0;", $"lista restaurada ({RegRead(K, "lista").value})");
            Check(!LoadBackup().ContainsKey("st"), "copia eliminada tras revertir");
            Check(Revert(["st"]).Results[0].Error is not null, "revertir sin copia avisa en vez de inventar");

            // Todos los destinos son fixtures HKCU; nunca se usan operaciones reales del catálogo.
            var originalFixture = CatalogOverride;
            var fixture = originalFixture!()[0];
            SaveBackup(new JsonObject { ["st"] = new JsonObject { ["at"] = "x" } });
            Check(!List()[0].HasBackup, "copia incompleta no se ofrece como respaldo verificable");
            Check(!Revert(["st"]).Ok && RegRead(K, "existente").value is 7, "rechaza Deshacer con copia incompleta sin cambiar valores");
            SaveBackup(new JsonObject());
            SysOverride = () => (30000, false, false);
            var specs = new[] { "safe", "network", "bios", "security", "reboot", "ask", "experimental", "personal", "risk", "blocked" };
            var fixtures = specs.Select(id => {
                var o = (JsonObject)fixture.DeepClone(); o["id"] = "batch-" + id; o["group"] = "Windows";
                o["ops"] = new JsonArray(new JsonObject { ["reg"] = K, ["name"] = "batch-" + id, ["type"] = "dword", ["value"] = 1L });
                if (id == "network") o["group"] = "Red";
                if (id == "bios") o["group"] = "BIOS";
                if (id == "security") o["group"] = "Seguridad";
                if (id == "personal") o["group"] = "Personalizar";
                if (id == "reboot") o["reboot"] = true;
                if (id == "ask") o["ask"] = "Confirmar fixture";
                if (id == "experimental") o["status"] = "experimental";
                if (id == "risk") o["risk"] = "medio";
                if (id == "blocked") o["minBuild"] = int.MaxValue;
                RegDelete(K, "batch-" + id); return o;
            }).ToList();
            CatalogOverride = () => fixtures;
            var events = new List<(string Type, JsonObject Payload)>();
            AdminOps.Run("tweaksApply", new JsonObject { ["ids"] = new JsonArray(specs.Select(id => (JsonNode?)JsonValue.Create("batch-" + id)).ToArray()), ["safeBatch"] = true },
                (type, value) => events.Add((type, JsonSerializer.SerializeToNode(value, Program.Json)!.AsObject()))).GetAwaiter().GetResult();
            Check(RegRead(K, "batch-safe").value is 1, "lote backend aplica fixture elegible");
            foreach (var id in specs.Skip(1)) Check(RegRead(K, "batch-" + id).value is null, "lote backend excluye " + id);
            Check(events.Any(e => e.Type == "tweaksProgress" && (int?)e.Payload["completed"] == 0)
                && events.FindIndex(e => e.Type == "tweaksProgress") < events.FindIndex(e => e.Type == "tweaksDone"), "broker emite progreso real antes del resultado");
            Revert(specs.Select(id => "batch-" + id));
            CatalogOverride = originalFixture;

            // No se fabrica copia al pedir aplicar algo que ya estaba así.
            RegWrite(K, "nuevo", "dword", 4294967295L); RegWrite(K, "existente", "dword", 0L);
            RegWrite(K, "texto", "string", "cambiado"); RegDelete(K, "borrar");
            RegWrite(K, "lista", "string", "SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;GpuPreference=2;");
            SaveBackup(new JsonObject()); Apply(["st"]);
            Check(!List()[0].HasBackup, "aplicar estado previo no fabrica copia de Vigia");
            RegWrite(K, "existente", "dword", 7L);
            SaveBackup(new JsonObject { ["st"] = new JsonObject { ["at"] = "x" } });
            Check(!Apply(["st"]).Ok && RegRead(K, "existente").value is 7, "aplicar con copia incompleta no cambia valores ni pierde el original");
            SaveBackup(new JsonObject());

            RegDelete(K, "nuevo"); RegWrite(K, "existente", "dword", 7L); RegWrite(K, "texto", "string", "original"); RegWrite(K, "borrar", "dword", 1L);
            RegWrite(K, "lista", "string", "SwapEffectUpgradeEnable=1;VRROptimizeEnable=0;");
            // Alineación: catálogo real, pero redirigido a la clave aislada del selftest.
            using (var catalog = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json")!)
            {
                var align = JsonNode.Parse(catalog)!.AsArray().OfType<JsonObject>()
                    .Where(o => o["id"]!.GetValue<string>() is "taskbar-left" or "taskbar-center")
                    .Select(o => (JsonObject)o.DeepClone()).ToList();
                Check(align.Count == 2, "barra: izquierda y centro tienen identificadores distintos");
                foreach (var o in align) foreach (var op in o["ops"]!.AsArray()) op!["reg"] = K;
                CatalogOverride = () => align;
                SysOverride = () => (26100, false, false);
                RegWrite(K, "TaskbarAl", "dword", 0L);
                Check(List().Single(t => t.Id == "taskbar-left").State == "applied" && List().Single(t => t.Id == "taskbar-center").State == "off",
                    "barra: lectura identifica izquierda sin inventar centro");
                Check(Apply(["taskbar-center"]).Ok && RegRead(K, "TaskbarAl").value is 1 && LoadBackup().ContainsKey("taskbar-center"),
                    "barra: centrar guarda copia y escribe 1 en clave aislada");
                Check(Revert(["taskbar-center"]).Ok && RegRead(K, "TaskbarAl").value is 0,
                    "barra: deshacer centro devuelve izquierda exacta");
                RegWrite(K, "TaskbarAl", "dword", 1L);
                Check(Apply(["taskbar-left"]).Ok && RegRead(K, "TaskbarAl").value is 0 && LoadBackup().ContainsKey("taskbar-left"),
                    "barra: ID histórico de izquierda sigue creando su propia copia");
                Check(Revert(["taskbar-left"]).Ok && RegRead(K, "TaskbarAl").value is 1,
                    "barra: copia de izquierda devuelve centro sin migrar ID");
                RegDelete(K, "TaskbarAl");
                Check(Apply(["taskbar-center"]).Ok && Revert(["taskbar-center"]).Ok && RegRead(K, "TaskbarAl").value is null,
                    "barra: si no había valor, deshacer elimina el valor creado");
                SysOverride = null;
            }

            // Agrupar sin etiquetas: mismo registro que el ID antiguo, nunca se reciclan sus copias.
            using (var catalog = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json")!)
            {
                var icons = JsonNode.Parse(catalog)!.AsArray().OfType<JsonObject>()
                    .Where(o => o["id"]!.GetValue<string>() is "taskbar-icons" or "taskbar-nogroup")
                    .Select(o => (JsonObject)o.DeepClone()).ToList();
                foreach (var o in icons) foreach (var op in o["ops"]!.AsArray()) op!["reg"] = K;
                CatalogOverride = () => icons; SysOverride = () => (26100, false, false);
                string[] names = ["TaskbarGlomLevel", "MMTaskbarGlomLevel"];
                foreach (int? initial in new int?[] { 0, 2, null, 1, 99 }) {
                    SaveBackup(new JsonObject());
                    foreach (var name in names) { if (initial is int v) RegWrite(K, name, "dword", (long)v); else RegDelete(K, name); }
                    var state = List().Single(t => t.Id == "taskbar-icons");
                    Check(state.State == (initial == 0 ? "applied" : "off") && !state.HasBackup && state.Ask is { Length: > 0 } && state.BatchEligible,
                        $"solo iconos: lectura exacta, entra en «la mejor configuración» con su aviso (previo={initial?.ToString() ?? "ausente"})");
                    Check(Apply(["taskbar-icons"]).Ok && names.All(n => RegRead(K, n).value is 0), "solo iconos: aplicar escribe ambos ceros en fixture");
                    if (initial == 0) Check(!LoadBackup().ContainsKey("taskbar-icons"), "solo iconos: no inventa respaldo si ya estaba puesto");
                    else Check(Revert(["taskbar-icons"]).Ok && names.All(n => Equals(RegRead(K, n).value, initial)),
                        "solo iconos: Deshacer restaura ambos valores exactos, incluso ausentes o no habituales");
                }
                SaveBackup(new JsonObject()); RegWrite(K, names[0], "dword", 0L); RegWrite(K, names[1], "dword", 2L);
                Check(List().Single(t => t.Id == "taskbar-icons").State == "partial" && Apply(["taskbar-icons"]).Ok && Revert(["taskbar-icons"]).Ok
                    && RegRead(K, names[0]).value is 0 && RegRead(K, names[1]).value is 2,
                    "solo iconos: barras con valores distintos se leen parciales y se restauran por separado");
                SaveBackup(new JsonObject()); foreach (var name in names) RegWrite(K, name, "string", "invalido");
                Check(List().Single(t => t.Id == "taskbar-icons").State == "off" && Apply(["taskbar-icons"]).Ok && Revert(["taskbar-icons"]).Ok
                    && names.All(n => RegRead(K, n).value is string text && text == "invalido"),
                    "solo iconos: tipo inválido no se presenta aplicado y Deshacer conserva su tipo original");
                SaveBackup(new JsonObject()); foreach (var name in names) RegWrite(K, name, "dword", 2L);
                Apply(["taskbar-icons"]); var savedIcons = SnapshotItem("taskbar-icons")!;
                Check(CheckSnapshot(savedIcons) is null, "solo iconos: snapshot completo aceptado");
                SaveBackup(new JsonObject { ["taskbar-icons"] = new JsonObject { ["at"] = "x", ["0"] = savedIcons["orig"]!["0"]!.DeepClone() } });
                Check(!List().Single(t => t.Id == "taskbar-icons").HasBackup && !Revert(["taskbar-icons"]).Ok && names.All(n => RegRead(K, n).value is 0),
                    "solo iconos: copia incompleta no autoriza Deshacer ni toca valores");
                SaveBackup(new JsonObject()); RestoreSnapshot(savedIcons); Check(Revert(["taskbar-icons"]).Ok && names.All(n => RegRead(K, n).value is 2), "solo iconos: snapshot conserva el original para Deshacer");
                SaveBackup(new JsonObject()); foreach (var name in names) RegWrite(K, name, "dword", 1L);
                var conflict = Apply(["taskbar-icons", "taskbar-nogroup"]);
                Check(!conflict.Ok && conflict.Results.Length == 2 && conflict.Results.All(r => !r.Ok) && names.All(n => RegRead(K, n).value is 1) && LoadBackup().Count == 0,
                    "solo iconos: lote con destinos opuestos rechazado antes de escribir o guardar originales");
                // el dueño lo pidió dentro del botón de «la mejor configuración» (la interfaz enseña antes la lista y su aviso)
                var safeIcons = Apply(["taskbar-icons"], safeBatch: true);
                Check(safeIcons.Ok && names.All(n => RegRead(K, n).value is 0) && LoadBackup().ContainsKey("taskbar-icons")
                    && Revert(["taskbar-icons"]).Ok && names.All(n => RegRead(K, n).value is 1),
                    "solo iconos: la mejor configuración lo aplica con copia y Deshacer vuelve al valor exacto");
                Check(!Apply(["taskbar-nogroup"], safeBatch: true).Ok && names.All(n => RegRead(K, n).value is 1),
                    "solo iconos: el contrario (con nombres) nunca entra en la mejor configuración");
                foreach (var name in names) RegWrite(K, name, "dword", 0L);
                Check(Apply(["taskbar-nogroup"]).Ok && names.All(n => RegRead(K, n).value is 2) && Revert(["taskbar-nogroup"]).Ok && names.All(n => RegRead(K, n).value is 0),
                    "solo iconos: ID histórico sigue escribiendo 2 y su copia restaura 0");
                SysOverride = () => (22621, false, false);
                Check(List().Single(t => t.Id == "taskbar-icons").Blocked is not null && !Apply(["taskbar-icons"]).Ok,
                    "solo iconos: bloqueado en builds de Windows no admitidas");
                SysOverride = null;
            }

            // Barra translúcida: enciende la transparencia y quita el color sólido; sus opuestos nunca van en el mismo lote.
            using (var catalog = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json")!)
            {
                var tl = JsonNode.Parse(catalog)!.AsArray().OfType<JsonObject>()
                    .Where(o => o["id"]!.GetValue<string>() is "taskbar-translucent" or "transparency-off" or "accent-taskbar")
                    .Select(o => (JsonObject)o.DeepClone()).ToList();
                Check(tl.Count == 3, "barra translúcida: ella y sus dos opuestos en el catálogo");
                foreach (var o in tl) foreach (var op in o["ops"]!.AsArray()) op!["reg"] = K;
                CatalogOverride = () => tl; SysOverride = () => (26100, false, false);
                SaveBackup(new JsonObject()); RegWrite(K, "EnableTransparency", "dword", 0L); RegWrite(K, "ColorPrevalence", "dword", 1L);
                var st0 = List().Single(t => t.Id == "taskbar-translucent");
                Check(st0.State == "off" && st0.Ask is { Length: > 0 } && st0.BatchEligible, "barra translúcida: sin transparencia y con color se lee apagada y entra en la mejor configuración");
                Check(!List().Single(t => t.Id == "transparency-off").BatchEligible, "barra translúcida: «Quitar la transparencia» no es elegible para el botón");
                foreach (var other in new[] { "transparency-off", "accent-taskbar" }) {
                    var bad = Apply(["taskbar-translucent", other]);
                    Check(!bad.Ok && bad.Results.All(r => !r.Ok) && RegRead(K, "EnableTransparency").value is 0 && RegRead(K, "ColorPrevalence").value is 1 && LoadBackup().Count == 0,
                        $"barra translúcida: lote con {other} rechazado antes de escribir o guardar copias");
                }
                Check(!Apply(["transparency-off"], safeBatch: true).Ok && RegRead(K, "EnableTransparency").value is 0 && LoadBackup().Count == 0,
                    "barra translúcida: el lote seguro rechaza «Quitar la transparencia»");
                Check(Apply(["taskbar-translucent"], safeBatch: true).Ok && RegRead(K, "EnableTransparency").value is 1 && RegRead(K, "ColorPrevalence").value is 0
                    && List().Single(t => t.Id == "taskbar-translucent").State == "applied" && LoadBackup().ContainsKey("taskbar-translucent"),
                    "barra translúcida: la mejor configuración la aplica con copia");
                Check(Revert(["taskbar-translucent"]).Ok && RegRead(K, "EnableTransparency").value is 0 && RegRead(K, "ColorPrevalence").value is 1,
                    "barra translúcida: Deshacer devuelve la transparencia y el color exactos de antes");
                SaveBackup(new JsonObject()); RegDelete(K, "EnableTransparency"); RegDelete(K, "ColorPrevalence");
                Check(Apply(["taskbar-translucent"]).Ok && Revert(["taskbar-translucent"]).Ok && RegRead(K, "EnableTransparency").value is null && RegRead(K, "ColorPrevalence").value is null,
                    "barra translúcida: si no había valores, Deshacer los quita");
                SaveBackup(new JsonObject()); CatalogOverride = null; SysOverride = null;
            }

            // Opciones de escritorio retiradas solo de la oferta: nunca se revierten al arrancar.
            using (var catalog = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json")!)
            {
                var desktop = JsonNode.Parse(catalog)!.AsArray().OfType<JsonObject>()
                    .Where(o => o["id"]!.GetValue<string>() is "desktop-thispc" or "desktop-controlpanel" or "desktop-userfolder")
                    .Select(o => (JsonObject)o.DeepClone()).ToList();
                Check(desktop.Count == 3, "escritorio: IDs históricos conservados para Copias");
                foreach (var o in desktop) {
                    o["retired"] = true; o["status"] = "deprecated"; o["autoUndo"] = false;
                    foreach (var op in o["ops"]!.AsArray()) op!["reg"] = K;
                }
                CatalogOverride = () => desktop;
                SaveBackup(new JsonObject());
                foreach (var o in desktop) {
                    var d = ToDef(o); var name = (string)d.Ops[0]!["name"]!;
                    RegWrite(K, name, "dword", 1L);
                    var bk = LoadBackup(); bk[d.Id] = Capture(d); SaveBackup(bk);
                    RegWrite(K, name, "dword", 0L);
                }
                var oldCopies = desktop.Select(o => SnapshotItem((string)o["id"]!)!).ToList();
                Check(List().Count == 0 && Apply(desktop.Select(o => (string)o["id"]!)).Results.Length == 0,
                    "escritorio: retirados no salen ni se pueden aplicar");
                var undoAuto = UndoRetired();
                Check(!RetiredPending() && undoAuto is null && desktop.All(o => LoadBackup().ContainsKey((string)o["id"]!)
                    && RegRead(K, (string)o["ops"]![0]!["name"]!).value is 0),
                    "escritorio: mantenimiento automático no toca iconos ni borra originales");
                foreach (var it in oldCopies) {
                    var id = (string)it["id"]!; var d = desktop.Single(o => (string)o["id"]! == id);
                    var name = (string)d["ops"]![0]!["name"]!;
                    Check(CheckSnapshot(it) is null && Revert([id]).Ok && RegRead(K, name).value is 1,
                        $"escritorio: Deshacer histórico sigue disponible por ID ({id})");
                    RestoreSnapshot(it);
                    Check(RegRead(K, name).value is 0 && LoadBackup().ContainsKey(id) && Revert([id]).Ok && RegRead(K, name).value is 1,
                        $"escritorio: snapshot antiguo restaura valor y original para Deshacer ({id})");
                }
                SaveBackup(new JsonObject());
                var legacy = (JsonObject)desktop[0].DeepClone(); legacy["id"] = "retired-legacy"; legacy.Remove("autoUndo");
                CatalogOverride = () => [legacy];
                var ld = ToDef(legacy); var ln = (string)ld.Ops[0]!["name"]!;
                RegWrite(K, ln, "dword", 1L); SaveBackup(new JsonObject { [ld.Id] = Capture(ld) }); RegWrite(K, ln, "dword", 0L);
                Check(RetiredPending() && UndoRetired() is { Ok: true } && RegRead(K, ln).value is 1,
                    "retirados antiguos: sin autoUndo explícito conserva su saneamiento automático");
            }

            // protecciones: con «Batería y suspensión» protegida, un ajuste que la toca no se ofrece ni se aplica; sin ella, sí
            RegDelete(K, "protegido");
            CatalogOverride = () => [JsonNode.Parse($$"""
                {"id":"stp","group":"t","title":"t","detail":"t","tested":true,"protect":["laptop"],"ops":[
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"protegido","type":"dword","value":1}]}
                """)!.AsObject()];
            try
            {
                Protections.Override = () => ["laptop"];
                var pb = Apply(["stp"]);
                Check(List()[0].Blocked is { } why && why.Contains("Batería y suspensión") && !pb.Results[0].Ok && RegRead(K, "protegido").value is null,
                    $"protección encendida: se bloquea y no se escribe ({pb.Results[0].Error})");
                Protections.Override = () => [];
                var pa = Apply(["stp"]);
                Check(List()[0].Blocked is null && pa.Ok && RegRead(K, "protegido").value is 1, "otras protecciones no lo bloquean: se aplica");
                Check(Revert(["stp"]).Ok && RegRead(K, "protegido").value is null, "y se deshace");
            }
            finally { Protections.Override = null; RegDelete(K, "protegido"); }
            Check(Protections.Clean(["update", "update", "nada", "print", "laptop"]).SequenceEqual(["update", "laptop"]) && Protections.Clean(null).Count == 0,
                "solo zonas conocidas, sin repetir (la impresora ya no es zona)");
            Protections.Override = () => [];
            Check(Protections.Active().Contains("update"), "Windows Update permanece protegido sin casilla ni selección del usuario");
            using (var catalog = typeof(Tweaks).Assembly.GetManifestResourceStream("Vigia.tweaks.json")!) {
                var protectedUpdates = JsonNode.Parse(catalog)!.AsArray().OfType<JsonObject>()
                    .Where(o => o["id"]!.GetValue<string>() is "update-control" or "wu-drivers-off")
                    .Select(o => (JsonObject)o.DeepClone()).ToList();
                foreach (var o in protectedUpdates) o["ops"] = new JsonArray(new JsonObject {
                    ["reg"] = K, ["name"] = (string)o["id"]!, ["type"] = "dword", ["value"] = 1L });
                CatalogOverride = () => protectedUpdates;
                var refusedUpdates = Apply(protectedUpdates.Select(o => (string)o["id"]!));
                Check(protectedUpdates.Count == 2 && !refusedUpdates.Ok && refusedUpdates.Results.All(r => !r.Ok)
                    && List().All(t => t.Blocked is { } reason && reason.Contains("Windows Update") && !reason.Contains("marcaste") && !reason.Contains("Ajustes"))
                    && protectedUpdates.All(o => RegRead(K, (string)o["id"]!).value is null),
                    "Windows Update: selección vacía sigue bloqueando escrituras con motivo sin referencia obsoleta");
            }
            Protections.Override = null;
            Protections.BatteryOverride = true; var dl = Protections.Defaults();
            Protections.BatteryOverride = false; var dd = Protections.Defaults();
            Protections.BatteryOverride = null;
            Check(dl.SequenceEqual(["laptop"]) && dd.Count == 0, "de fábrica: «Batería y suspensión» solo si tiene batería");

            // falla a mitad (tercera operación con un tipo que no existe): las dos primeras tienen que volver
            CatalogOverride = () => [JsonNode.Parse($$"""
                {"id":"stx","group":"t","title":"t","detail":"t","tested":true,"ops":[
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"existente","type":"dword","value":0},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"nuevo","type":"dword","value":5},
                  {"reg":"{{K.Replace("\\", "\\\\")}}","name":"texto","type":"bogus","value":"x"}]}
                """)!.AsObject()];
            var px = Apply(["stx"]);
            Check(!px.Ok && px.Results[0].Error is { } pe && pe.Contains("quedó como estaba"), $"fallo a mitad: avisa ({px.Results[0].Error})");
            Check(RegRead(K, "existente").value is 7 && RegRead(K, "nuevo").value is null, "fallo a mitad: lo ya cambiado vuelve (7 y sin «nuevo»)");
            Check(!LoadBackup().ContainsKey("stx") && List()[0].State == "off", "fallo a mitad: no queda como aplicado ni con copia colgando");

            // directivas de privacidad: build mínima, Home, PC de empresa y directiva que ya puso otro (todo en HKCU\Software\Vigia\SelfTest)
            {
                var KP = K.Replace("\\", "\\\\");
                CatalogOverride = () => [JsonNode.Parse($$"""
                    {"id":"stpol","group":"t","title":"t","detail":"t","ask":"t","minBuild":17763,"editions":"pro","policy":true,"ops":[
                      {"reg":"{{KP}}\\Pol","name":"Allow","type":"dword","value":0},
                      {"reg":"{{KP}}\\Pol","name":"Override","type":"dword","value":1}]}
                    """)!.AsObject()];
                var sys = (Build: 26100, Home: false, Managed: false);
                SysOverride = () => sys;
                RegDelete(K + @"\Pol", "Allow"); RegDelete(K + @"\Pol", "Override");
                var v0 = List()[0];
                Check(v0.State == "off" && v0.Blocked is null && v0.Ask == "t", $"directiva: sin la clave = sin aplicar, se puede elegir y trae su aviso ({v0.State}, {v0.Blocked})");
                var pa = Apply(["stpol"]);
                Check(pa.Ok && pa.Results[0].State == "applied" && RegRead(K + @"\Pol", "Allow").value is 0 && RegRead(K + @"\Pol", "Override").value is 1,
                    $"directiva: aplicar y comprobar los dos valores ({pa.Results[0].State} {pa.Results[0].Error})");
                var pr = Revert(["stpol"]);
                Check(pr.Ok && RegRead(K + @"\Pol", "Allow").value is null && RegRead(K + @"\Pol", "Override").value is null,
                    "directiva: restaurar borra los valores que no existían (la clave vuelve a no tener nada)");
                sys = (Build: 17134, Home: false, Managed: false);
                var ob = Apply(["stpol"]);
                Check(!ob.Ok && ob.Results[0].Error!.Contains("17763") && RegRead(K + @"\Pol", "Allow").value is null, "directiva: Windows más viejo que el documentado = no se aplica");
                sys = (Build: 26100, Home: true, Managed: false);
                var oh = Apply(["stpol"]);
                Check(!oh.Ok && List()[0].Blocked is not null && RegRead(K + @"\Pol", "Allow").value is null, "directiva: en Windows Home no se aplica (Microsoft no la documenta ahí)");
                sys = (Build: 26100, Home: false, Managed: true);
                var om = Apply(["stpol"]);
                Check(!om.Ok && RegRead(K + @"\Pol", "Allow").value is null, "directiva: PC de una organización = no se toca");
                sys = (Build: 26100, Home: false, Managed: false);
                RegWrite(K + @"\Pol", "Allow", "dword", 1L);   // la puso «la organización»
                var oo = Apply(["stpol"]);
                Check(!oo.Ok && RegRead(K + @"\Pol", "Allow").value is 1 && RegRead(K + @"\Pol", "Override").value is null,
                    "directiva ajena con otro valor: no se pisa ni se añade nada");
                Check(Revert(["stpol"]).Results[0].Error is not null && RegRead(K + @"\Pol", "Allow").value is 1, "directiva ajena: restaurar sin copia no la borra");
                RegWrite(K + @"\Pol", "Allow", "dword", 0L); RegWrite(K + @"\Pol", "Override", "dword", 1L);
                Check(List()[0].State == "applied", "directiva ya puesta por otro con el mismo valor: sale como aplicada");
                SysOverride = null;
            }

            // Ratones: datos simulados; estas comprobaciones nunca escriben en WMI.
            {
                var mice = SelectMouseWake([("Mouse", "HID\\A"), ("mouse", "HID\\B"), ("Keyboard", "HID\\C"), ("Net", "PCI\\D")],
                    [("hid\\a_0", true), ("HID\\B_0", false), ("HID\\C_0", true), ("PCI\\D_0", true), ("HID\\A_1", true)]);
                Check(mice.Count == 2 && mice["HID\\A_0"] && !mice["hid\\b_0"], "ratones: solo PNPClass Mouse e instancia _0, sin distinguir mayúsculas");
                var saved = MouseWakeBackup(mice);
                Check(saved.Count == 1 && (bool?)saved["hid\\a_0"] == true, "ratones: la copia solo incluye los que estaban en True");
                Check(MouseWakeTargets(saved, mice).SequenceEqual(["hid\\a_0"]), "ratones: aplicar y deshacer solo seleccionan el que estaba en True");
                saved["HID\\B_0"] = false; saved["HID\\C_0"] = true;
                Check(MouseWakeTargets(saved, mice).SequenceEqual(["hid\\a_0"]), "ratones: deshacer no activa False ni teclados aunque estén en la copia");
                mice.Remove("HID\\A_0");
                Check(MouseWakeTargets(saved, mice).Length == 0, "ratones: un dispositivo desaparecido se salta");
                CatalogOverride = () => [JsonNode.Parse("""{"id":"stmw","group":"t","title":"t","detail":"t","tested":true,"ops":[{"special":"mouse-wake-off"}]}""")!.AsObject()];
                Check(CheckSnapshot(new JsonObject { ["id"] = "stmw", ["saved"] = new JsonObject { ["0"] = new JsonObject { ["mice"] = MouseWakeBackup(mice) } } }) is null,
                    "ratones: la copia simulada pasa la revisión de Copias");
            }

            // NetBIOS: tarjeta por tarjeta, con copia de cada una y vuelta exacta (en HKCU\Software\Vigia\SelfTest\NetBT, no en la red real)
            {
                var realRoot = NetbtRoot;
                const string nbA = "Tcpip_{11111111-1111-1111-1111-111111111111}", nbB = "Tcpip_{22222222-2222-2222-2222-222222222222}";
                try
                {
                    NetbtRoot = K + @"\NetBT";
                    RegWrite($@"{NetbtRoot}\{nbA}", "NetbiosOptions", "dword", 0L); RegWrite($@"{NetbtRoot}\{nbB}", "NetbiosOptions", "dword", 1L);
                    RegWrite($@"{NetbtRoot}\Otra", "NetbiosOptions", "dword", 1L);   // no es una tarjeta: no se toca
                    CatalogOverride = () => [JsonNode.Parse("""{"id":"stnb","group":"t","title":"t","detail":"t","tested":true,"ops":[{"special":"netbios-off"}]}""")!.AsObject()];
                    Check(List()[0].State == "off", "netbios: encendido en alguna tarjeta = sin aplicar");
                    var nb = Apply(["stnb"]);
                    Check(nb.Ok && RegRead($@"{NetbtRoot}\{nbA}", "NetbiosOptions").value is 2 && RegRead($@"{NetbtRoot}\{nbB}", "NetbiosOptions").value is 2
                          && RegRead($@"{NetbtRoot}\Otra", "NetbiosOptions").value is 1 && List()[0].State == "applied", "netbios: aplicar pone 2 en cada tarjeta y nada más");
                    var cap = Capture(All()[0]);
                    Check(CheckSnapshot(new JsonObject { ["id"] = "stnb", ["saved"] = cap }) is null, "netbios: su copia pasa la revisión de Copias");
                    Check(CheckSnapshot(new JsonObject { ["id"] = "stnb", ["saved"] = new JsonObject { ["0"] = new JsonObject { ["ifaces"] = new JsonObject { [@"..\Run"] = new JsonObject { ["existed"] = false } } } } }) is not null,
                        "netbios: una copia con otra clave que no es una tarjeta se rechaza");
                    var nr = Revert(["stnb"]);
                    Check(nr.Ok && RegRead($@"{NetbtRoot}\{nbA}", "NetbiosOptions").value is 0 && RegRead($@"{NetbtRoot}\{nbB}", "NetbiosOptions").value is 1 && List()[0].State == "off",
                        "netbios: deshacer devuelve cada tarjeta a su valor (0 y 1)");
                    RegDelete($@"{NetbtRoot}\{nbA}", "NetbiosOptions"); RegDelete($@"{NetbtRoot}\{nbB}", "NetbiosOptions"); RegDelete($@"{NetbtRoot}\Otra", "NetbiosOptions");
                    Check(List()[0].State == "off", "netbios: sin valor puesto (lo que diga el router) = sin aplicar");
                }
                finally
                {
                    foreach (var nbn in new[] { nbA, nbB, "Otra" }) RegDelete($@"{NetbtRoot}\{nbn}", "NetbiosOptions");
                    NetbtRoot = realRoot;
                }
            }

            // «alt»: el ajuste puesto desde Configuración (otra clave) cuenta como «ya lo tenías»; Vigia no escribe nada
            {
                var KP = K.Replace("\\", "\\\\");
                CatalogOverride = () => [JsonNode.Parse($$"""
                    {"id":"stalt","group":"t","title":"t","detail":"t","tested":true,"ops":[
                      {"reg":"{{KP}}\\AltPol","name":"Off","type":"dword","value":1}],
                     "alt":[[{"reg":"{{KP}}\\AltSet","name":"On","type":"dword","value":0}],
                            [{"reg":"{{KP}}\\AltSet","name":"Hist","type":"dword","value":0,"absent":0},{"reg":"{{KP}}\\AltSet","name":"Two","type":"dword","value":0}]]}
                    """)!.AsObject()];
                RegDelete(K + @"\AltPol", "Off"); RegDelete(K + @"\AltSet", "On"); RegDelete(K + @"\AltSet", "Hist"); RegDelete(K + @"\AltSet", "Two");
                Check(List()[0] is { State: "off", Own: false }, "alt: sin la directiva ni el equivalente = sin aplicar");
                RegWrite(K + @"\AltSet", "On", "dword", 1L);
                Check(List()[0] is { State: "off", Own: false }, "alt: el equivalente con otro valor no cuenta");
                RegWrite(K + @"\AltSet", "On", "dword", 0L);
                var va = List()[0];
                Check(va is { State: "applied", Own: true, HasBackup: false } && va.Note == OwnNote, "alt: puesto desde Configuración = «ya lo tenías» (aplicado, sin copia)");
                Check(RegRead(K + @"\AltPol", "Off").value is null, "alt: Vigia no escribe la directiva por detectar el equivalente");
                RegDelete(K + @"\AltSet", "On");
                Check(List()[0].State == "off", "alt: un conjunto a medias no cuenta (falta «Two»)");
                RegWrite(K + @"\AltSet", "Two", "dword", 0L);
                Check(List()[0] is { State: "applied", Own: true }, "alt: valor ausente que Windows trata como apagado («absent») + el otro = cuenta");
                RegWrite(K + @"\AltPol", "Off", "dword", 1L);
                Check(List()[0] is { State: "applied", Own: false }, "alt: con la directiva de Vigia puesta, manda la directiva");
                RegDelete(K + @"\AltPol", "Off"); RegDelete(K + @"\AltSet", "Two");
            }

            // valor que Windows da por puesto si no existe (modo juego): sin el valor cuenta como su valor de fábrica
            {
                var KA = K.Replace("\\", "\\\\");
                CatalogOverride = () => [JsonNode.Parse($$"""
                    {"id":"stab","group":"t","title":"t","detail":"t","tested":true,"ops":[
                      {"reg":"{{KA}}","name":"fabrica1","type":"dword","value":1,"absent":1},
                      {"reg":"{{KA}}","name":"fabrica2","type":"dword","value":1,"absent":1}]}
                    """)!.AsObject()];
                RegDelete(K, "fabrica1"); RegDelete(K, "fabrica2");
                Check(List()[0].State == "applied", "valor de fábrica: sin los valores cuenta como encendido");
                RegWrite(K, "fabrica1", "dword", 1L);
                Check(List()[0].State == "applied", "valor de fábrica: uno puesto y el otro sin escribir = encendido");
                RegWrite(K, "fabrica1", "dword", 0L);
                Check(List()[0].State != "applied", "valor de fábrica: apagado a mano se ve apagado");
                RegDelete(K, "fabrica1"); RegDelete(K, "fabrica2");
            }

            // Plan de energía en memoria: +60 s y de vuelta, sin llamar a powrprof para escribir.
            var vop = new JsonObject { ["power"] = "7516b95f-f776-4464-8c53-06167f40cc99/3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e", ["ac"] = 0 };
            if (PowerAc(vop) is { } was)
            {
                vop["ac"] = was + 60;
                CatalogOverride = () => [new JsonObject { ["id"] = "stp", ["group"] = "t", ["title"] = "t", ["detail"] = "t", ["tested"] = true, ["ops"] = new JsonArray(vop.DeepClone()) }];
                var pa = Apply(["stp"]);
                Check(pa.Ok && PowerAc(vop) == was + 60, $"plan de energía: aplicar ({PowerAc(vop)})");
                var pr = Revert(["stp"]);
                Check(pr.Ok && PowerAc(vop) == was, $"plan de energía: vuelve al valor de antes ({PowerAc(vop)} = {was})");
            }
            else Check(false, "plan de energía: no se pudo leer");
        }
        catch (Exception e) { Check(false, $"excepción: {e}"); }
        finally
        {
            RegistryFixture = null;
            CatalogOverride = null; SysOverride = null;
            if (realBackup is null) File.Delete(BackupPath); else File.WriteAllText(BackupPath, realBackup);
            // El fixture en memoria no crea claves de Windows.
        }
        var pass = log.All(l => l.StartsWith("OK"));
        return string.Join(Environment.NewLine, log) + Environment.NewLine + (pass ? "PASS" : "FAIL");
    }
}

/// <summary>Puntos de restauración del sistema (WMI root\default:SystemRestore).</summary>
public static class RestorePoint
{
    public record Result(bool Ok, string Message, bool Off = false, bool Enabled = false);

    // Autoprueba: sustituyen a Windows (crear el punto, activar la protección, directivas) sin tocar el PC.
    internal static Func<string, Result>? CreateForTest;
    internal static Func<Result>? EnableForTest;
    internal static bool? PolicyForTest;

    /// <summary>True si una directiva del equipo (trabajo o escuela) apaga Restaurar sistema o su configuración: Vigia no la cambia.</summary>
    public static bool PolicyBlocks()
    {
        if (PolicyForTest is bool b) return b;
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Policies\Microsoft\Windows NT\SystemRestore");
            return (k?.GetValue("DisableSR") is int a && a == 1) || (k?.GetValue("DisableConfig") is int c && c == 1);
        }
        catch { return false; }
    }

    /// <summary>
    /// Crea el punto y, si la protección del sistema está apagada en C:, la activa (lo mismo que «Configurar» → «Activar
    /// la protección del sistema») y lo vuelve a intentar. Windows reserva para los puntos hasta un 5 % del disco (10 GB
    /// como mucho) y borra los viejos solo. Con una directiva del equipo que la apague, no se toca.
    /// </summary>
    public static Result CreateEnsuring(string description)
    {
        var create = CreateForTest ?? Create;
        var r = create(description);
        if (r.Ok || !r.Off) return r;
        if (PolicyBlocks())
            return new(false, "La protección del sistema está apagada en C: por una directiva de este equipo (trabajo o escuela). Vigia no la cambia.", Off: true);
        var en = EnableForTest?.Invoke() ?? EnableC();
        UiMessage.Note("sr-enable-c:" + (en.Ok ? "ok" : "fail") + " " + en.Message);   // ui.log, no sale en pantalla
        if (!en.Ok) return new(false, en.Message, Off: true);
        var r2 = create(description);
        return r2.Ok ? new(true, "Protección del sistema activada en C: y punto de restauración creado.", Enabled: true) : r2 with { Enabled = true };
    }

    /// <summary>Activa la protección del sistema en C: (lo mismo que «Configurar» en Propiedades del sistema).</summary>
    public static Result EnableC()
    {
        try
        {
            using var cls = new ManagementClass(@"\\.\root\default", "SystemRestore", null);
            var p = cls.GetMethodParameters("Enable");
            p["Drive"] = @"C:\";
            var rv = Convert.ToUInt32(cls.InvokeMethod("Enable", p, null)["ReturnValue"]);
            return rv == 0 ? new(true, "Protección del sistema activada en C:.") : new(false, $"Windows no activó la protección del sistema (código {rv}).");
        }
        catch (Exception e) { return new(false, $"No se pudo activar la protección del sistema: {e.Message}"); }
    }

    public static int Count()
    {
        try { using var s = new ManagementObjectSearcher(@"root\default", "SELECT SequenceNumber FROM SystemRestore"); return s.Get().Count; }
        catch { return -1; }
    }

    /// <summary>True si C: no tiene la protección del sistema activada (RPSessionInterval = 0 o sin configurar).</summary>
    public static bool ProtectionOff()
    {
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore");
            if (k?.GetValue("RPSessionInterval") is int i && i == 0) return true;
            using var s = new ManagementObjectSearcher(@"root\cimv2", "SELECT * FROM Win32_ShadowStorage");
            foreach (ManagementObject o in s.Get())
                if (((string?)o["Volume"])?.Length > 0) return false;   // hay almacenamiento de instantáneas configurado
            return true;
        }
        catch { return false; }
    }

    /// <summary>
    /// Crea el punto con un límite de tiempo: en algunos equipos (VSS ocupado, disco lento) Windows se queda
    /// minutos sin responder. Pasado el límite seguimos: la copia propia de Vigia ya cubre «Volver a como estaba».
    /// </summary>
    public static Result Create(string description) => Create(description, TimeSpan.FromMinutes(3));

    public static Result Create(string description, TimeSpan limit)
    {
        var t = Task.Run(() => CreateNow(description));
        return t.Wait(limit) ? t.Result
            : new(false, "Windows tardó demasiado en crear el punto de restauración; seguimos con la copia de Vigia.");
    }

    static Result CreateNow(string description)
    {
        const string K = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore";
        object? prevFreq = null;
        try
        {
            var before = Count();
            // Windows solo crea un punto cada 24 h salvo que se baje esta frecuencia; se restaura después.
            using (var k = Registry.LocalMachine.CreateSubKey(K, true)) { prevFreq = k.GetValue("SystemRestorePointCreationFrequency"); k.SetValue("SystemRestorePointCreationFrequency", 0, RegistryValueKind.DWord); }
            using var cls = new ManagementClass(@"\\.\root\default", "SystemRestore", null);
            var p = cls.GetMethodParameters("CreateRestorePoint");
            p["Description"] = description; p["RestorePointType"] = 12; p["EventType"] = 100;
            var rv = Convert.ToUInt32(cls.InvokeMethod("CreateRestorePoint", p, null)["ReturnValue"]);
            if (rv == 1058) return new(false, "La protección del sistema está apagada en C:.", Off: true);
            if (rv != 0) return new(false, $"Windows no creó el punto de restauración (código {rv}).");
            // Windows tarda unos segundos en listar el punto nuevo
            for (var i = 0; i < 20 && Count() <= before; i++) System.Threading.Thread.Sleep(1000);
            if (Count() > before) return new(true, "Punto de restauración creado.");
            // con la protección apagada Windows a veces responde 0 sin crear nada
            return ProtectionOff() ? new(false, "La protección del sistema está apagada en C:.", Off: true)
                                   : new(false, "Windows aceptó la orden pero no apareció un punto nuevo.");
        }
        catch (Exception e)
        {
            if (ProtectionOff()) return new(false, "La protección del sistema está apagada en C:.", Off: true);
            return new(false, $"No se pudo crear el punto de restauración: {(string.IsNullOrWhiteSpace(e.Message) ? e.GetType().Name : e.Message)}");
        }
        finally
        {
            try
            {
                using var k = Registry.LocalMachine.CreateSubKey(K, true);
                if (prevFreq is null) k.DeleteValue("SystemRestorePointCreationFrequency", false); else k.SetValue("SystemRestorePointCreationFrequency", prevFreq, RegistryValueKind.DWord);
            }
            catch { }
        }
    }
}
