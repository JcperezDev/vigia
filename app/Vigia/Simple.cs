namespace Vigia;

/// <summary>
/// Modo simple: unas pocas preguntas y Vigia hace el resto con lo que ya tiene (ajustes, apps, limpieza, memoria).
/// No trae ajustes propios: solo elige del catálogo, así cada cambio pasa por la misma copia de seguridad y se
/// puede volver atrás desde «Volver a como estaba». Solo propone ajustes «recommended» u «optional» del catálogo:
/// lo demás de Ajustes (plan de energía al 100 %, MMCSS, prioridad del procesador, USB/PCIe sin ahorro…) sale también
/// como pregunta pero marcado «No» de entrada, y nada de apps se quita si el usuario no la marca.
/// </summary>
public static class Simple
{
    public record Answers(bool Games = true, bool Printer = true, bool Xbox = false, bool Search = true, bool Laptop = false,
        bool Visual = true, bool Privacy = true, bool MemAuto = false, bool Clean = true, string[]? RemoveApps = null,
        bool Wallpaper = false, string[]? Skip = null, string[]? Extra = null);

    public record Stage(string Id, string Title, List<string> Tweaks, List<string> Apps);
    /// <summary>
    /// Un ajuste de Ajustes como pregunta Sí / No. On = la respuesta que Vigia marca de entrada (la configuración
    /// recomendada para lo que contestaste); el usuario la cambia con un clic.
    /// </summary>
    public record Choice(string Id, string Title, string Detail, string Stage, bool Reboot, bool On = false, string Group = "", string? Ask = null);
    public record Plan(List<Stage> Stages, bool Clean, bool MemAuto, int Changes, List<string>? Names = null, List<Choice>? Choices = null, int Done = 0);
    public record Step(int Index, string Id, string State, string? Detail);
    public record Report(bool Ok, int Applied, int Already, int Failed, int AppsRemoved, double CleanedMb, double FreedMb, bool NeedsReboot, List<string> Problems);

    static readonly string[] XboxApps = ["Microsoft.GamingApp", "Microsoft.XboxGamingOverlay", "Microsoft.XboxApp"];

    public static Plan Build(Answers a)
    {
        var perf = new List<string> { "browsers-bg", "widgets-off", "end-task" };
        // Fuera del modo simple (quedan en Ajustes, a mano): plan de energía al 100 %, USB/PCIe sin ahorro, MMCSS,
        // prioridad del procesador, GPU global, retraso de inicio (experimentales) e hibernación (es de almacenamiento).
        // HAGS tampoco: en algunas gráficas y drivers congela la imagen.
        if (a.Games) perf.AddRange(["windowed-opt", "vrr-windowed", "game-mode", "mouse-raw", "accessibility-keys"]);
        if (a.Games && !a.Xbox) perf.Add("game-dvr-off");
        // la transparencia ya no viene marcada: el dueño quiere la barra translúcida; sigue en la lista para quien la quite a mano
        if (a.Visual) perf.Add("animations-off");

        var priv = new List<string> { "suggestions-off", "background-apps" };
        if (a.Privacy) priv.AddRange(["start-web-off", "recall-off", "telemetry-off", "telemetry-tasks", "activity-off", "ad-id-off", "firefox-telemetry"]);
        // los informes de errores no: sin ellos no hay forma de saber por qué se cerró algo

        var svc = new List<string> { "smb1-off" };
        if (!a.Printer) svc.Add("print-off");

        var net = new List<string> { "p2p-updates-off" };

        // Solo se quita lo que el usuario desmarcó, una por una (lista de quitar, no de conservar: una lista vacía o que
        // no llegó a dibujarse nunca significa «quitar todo»). Las de Xbox no salen en esa lista y nunca se quitan desde
        // aquí: rompen Game Pass y Win+G; quedan en Apps, a mano.
        var wanted = new HashSet<string>(a.RemoveApps ?? [], StringComparer.OrdinalIgnoreCase);
        var apps = wanted.Count == 0 ? [] : Debloat.List().Where(x => x.Installed && x.Blocked is null && !XboxApps.Contains(x.Id) && wanted.Contains(x.Id))
            .Select(x => x.Id).ToList();

        // solo lo que existe en el catálogo, no está bloqueado y aún no está puesto
        var view = Tweaks.List().ToDictionary(t => t.Id);
        // y nunca nada experimental ni retirado, aunque alguien lo agregue a las listas de arriba por error
        List<string> Ok(List<string> ids) => ids.Distinct().Where(id => view.TryGetValue(id, out var t) && t.Blocked is null
            && t.Status is ("recommended" or "optional") && t.State is not ("applied" or "na")).ToList();

        // Todo lo demás de Ajustes también sale como pregunta, marcado «No» de entrada: lo que no está en la lista de
        // arriba es lo que depende de cada PC o no tiene mejora demostrada. Lo retirado y lo bloqueado no sale nunca.
        var picked = new List<string>[] { Ok(perf), Ok(priv), Ok(svc), Ok(net) };
        var byDefault = new HashSet<string>(picked.SelectMany(x => x), StringComparer.OrdinalIgnoreCase);
        var open = view.Values.Where(t => t.Blocked is null && t.Status is not ("deprecated" or "unsupported") && t.State is not ("applied" or "na")).ToList();
        var asked = new HashSet<string>(a.Extra ?? [], StringComparer.OrdinalIgnoreCase);
        var extra = open.Where(t => !byDefault.Contains(t.Id) && asked.Contains(t.Id)).Select(t => t.Id).ToList();

        var stages = new List<Stage>
        {
            new("backup", "Copia de seguridad", [], []),
            new("perf", "Rendimiento", picked[0], []),
            new("privacy", "Privacidad y anuncios", picked[1], []),
            new("services", "Servicios que no usas", picked[2], []),
            new("network", "Red", picked[3], []),
            new("extra", "Más ajustes", extra, []),
            new("apps", "Apps de Windows", [], apps),
            new("clean", "Limpieza", [], []),
            new("memory", "Memoria", [], []),
            new("wallpaper", "Fondo de VigiaOS", [], []),
        };
        // todo Ajustes (lo que falta por poner), en el orden del catálogo, con la respuesta recomendada ya marcada
        var stageOf = stages.SelectMany(s => s.Tweaks.Select(id => (id, s.Title))).ToDictionary(x => x.id, x => x.Title, StringComparer.OrdinalIgnoreCase);
        var choices = open.Select(t => new Choice(t.Id, t.Title, t.Detail, stageOf.TryGetValue(t.Id, out var st) ? st : "Más ajustes", t.Reboot,
            byDefault.Contains(t.Id), t.Group, t.Ask)).ToList();
        var done = view.Values.Count(t => t.Blocked is null && t.State == "applied");
        if (extra.Count == 0) stages.RemoveAll(s => s.Id == "extra");
        var skip = new HashSet<string>(a.Skip ?? [], StringComparer.OrdinalIgnoreCase);
        stages = stages.Select(s => s with { Tweaks = s.Tweaks.Where(id => !skip.Contains(id)).ToList() }).ToList();
        try { if (!a.Wallpaper || Wallpaper.Status().Ours) stages.RemoveAll(s => s.Id == "wallpaper"); } catch { }   // el fondo solo si dijo que sí
        if (!a.Clean) stages.RemoveAll(s => s.Id == "clean");
        // nombres de lo que se va a tocar, iguales a los de Ajustes, para decirlo en la pantalla
        var names = stages.SelectMany(s => s.Tweaks.Select(id => Tweaks.TitleOf(id) ?? s.Title)
            .Concat(s.Apps.Count > 0 ? [s.Title] : Array.Empty<string>())).Distinct().ToList();
        return new(stages, a.Clean, a.MemAuto, stages.Sum(s => s.Tweaks.Count + s.Apps.Count), names, choices, done);
    }

    /// <summary>Corre el plan en orden. Una etapa que falla no frena las demás; todo queda en el informe.</summary>
    public static Report Run(Plan plan, Action<Step> progress, Action<bool> setMemAuto)
    {
        int applied = 0, already = 0, failed = 0, removed = 0; double cleaned = 0, freed = 0; bool reboot = false;
        var problems = new List<string>();
        var titles = Tweaks.List().ToDictionary(t => t.Id, t => t.Title);
        for (int i = 0; i < plan.Stages.Count; i++)
        {
            var s = plan.Stages[i];
            progress(new(i, s.Id, "run", null));
            string state = "ok"; string? detail = null;
            try
            {
                switch (s.Id)
                {
                    case "backup":
                        Backups.EnsureOriginal(withRestorePoint: false);
                        var rp = RestorePoint.Create("Vigia: antes del modo simple");
                        detail = rp.Ok ? "Punto de restauración creado." : $"Sin punto de restauración ({rp.Message}). Igual se guarda copia de cada cambio.";
                        if (!rp.Ok) state = "warn";
                        break;
                    case "apps":
                        if (s.Apps.Count == 0) { detail = "Nada que quitar."; break; }
                        var res = Debloat.Remove(s.Apps);
                        removed += res.Count(r => r.Ok);
                        var bad = res.Where(r => !r.Ok).ToList();
                        detail = $"{res.Count(r => r.Ok)} quitadas" + (bad.Count > 0 ? $", {bad.Count} no se dejaron" : "") + ".";
                        if (bad.Count > 0) { state = "warn"; failed += bad.Count; problems.AddRange(bad.Select(b => $"{b.Id}: {b.Error}")); }
                        break;
                    case "clean":
                        var cr = Cleanup.Run(Cleanup.TempIds.Append("startup_left"));   // temporales + restos del inicio; la Papelera no: eso lo decide cada uno
                        cleaned = Math.Round(cr.FreedBytes / 1048576.0, 1);
                        detail = cleaned >= 1024 ? $"{cleaned / 1024:0.0} GB liberados." : $"{cleaned:0} MB liberados.";
                        break;
                    case "memory":
                        setMemAuto(plan.MemAuto);
                        // Suave: justo después de quitar apps y cambiar ajustes, vaciar la memoria de todos los procesos y
                        // combinar páginas dejaba el PC congelado un rato. Solo la caché en espera de baja prioridad.
                        var mr = Memory.Free(MemOptions.Safe);
                        freed = mr.CacheDroppedMb;
                        detail = (plan.MemAuto ? "Se soltará sola si quedan menos de 2 GB libres. " : "") + $"{mr.CacheDroppedMb:0} MB de caché en espera soltados ahora.";
                        break;
                    case "wallpaper":
                        var wd = Wallpaper.Apply();
                        detail = wd.Ok ? "Puesto. El de antes vuelve desde Apps de Windows." : wd.Message;
                        if (!wd.Ok) state = "warn";
                        break;
                    default:
                        if (s.Tweaks.Count == 0) { detail = "Ya estaba todo puesto."; break; }
                        var tb = Tweaks.Apply(s.Tweaks, restorePoint: false);
                        foreach (var r in tb.Results)
                        {
                            if (!r.Ok) { failed++; problems.Add($"{(titles.TryGetValue(r.Id, out var t) ? t : r.Id)}: {r.Error}"); }
                            else if (r.State == "na") already++;
                            else applied++;
                        }
                        reboot |= tb.NeedsReboot;
                        if (s.Id == "network") FlushDns();
                        var okc = tb.Results.Count(r => r.Ok);
                        detail = $"{okc} de {tb.Results.Length} listos.";
                        if (okc < tb.Results.Length) state = "warn";
                        break;
                }
            }
            catch (Exception e) { state = "warn"; failed++; detail = e.Message; problems.Add($"{s.Title}: {e.Message}"); }
            progress(new(i, s.Id, state, detail));
        }
        return new(failed == 0, applied, already, failed, removed, cleaned, freed, reboot, problems);
    }

    static void FlushDns()
    {
        try
        {
            using var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Tweaks.Sys("ipconfig.exe"), "/flushdns")
            { CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, WindowStyle = System.Diagnostics.ProcessWindowStyle.Hidden });
            p?.WaitForExit(5000);
        }
        catch { }
    }
}
