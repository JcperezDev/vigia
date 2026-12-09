using System.Globalization;
using System.Text.Json;

namespace Vigia;

/// <summary>
/// Icono en la bandeja («Mostrar iconos ocultos») con acciones rápidas en el clic derecho.
/// No tiene reloj propio ni sondea nada: el menú se arma cuando se abre y cada acción corre solo al hacer clic.
/// Cerrar la ventana la manda aquí en reposo (WebView2 suspendido); «Salir de Vigia» la cierra de verdad.
/// </summary>
sealed partial class MainForm
{
    NotifyIcon? _tray;
    readonly ContextMenuStrip _menu = new() { ShowImageMargin = false, ShowCheckMargin = true };
    bool _quitting;
    bool _trayBusy;

    internal const string ShowEventName = @"Local\" + Canal.Carpeta + ".Show";
    EventWaitHandle? _showEvent;
    RegisteredWaitHandle? _showWait;

    void InitTray()
    {
        // abrir Vigia otra vez (acceso directo, menú Inicio) estando en la bandeja: la otra instancia avisa por este evento.
        // RegisterWaitForSingleObject no gasta un hilo propio: espera en el pool del sistema.
        _showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowEventName);
        _showWait = ThreadPool.RegisterWaitForSingleObject(_showEvent, (_, _) => { if (!IsDisposed) BeginInvoke(() => ShowFromTray()); }, null, -1, false);
        _tray = new NotifyIcon { Text = Canal.Nombre, Icon = Icon ?? SystemIcons.Application, ContextMenuStrip = _menu, Visible = true };
        _menu.Opening += (_, _) => BuildMenu(_menu, Tr.Lang(_cfg));
        _tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) ShowFromTray(); };
        _tray.BalloonTipClicked += (_, _) =>
        {
            var v = _balloonView; var u = _balloonUpdate; _balloonView = null; _balloonUpdate = null;
            ShowFromTray(v);
            // la página estaba dormida en la bandeja: se le vuelve a dar la versión, y abre Novedades con «Actualizar»
            if (u is not null) _ = Task.Delay(1200).ContinueWith(_ => { try { if (!IsDisposed) BeginInvoke(() => Send("update", u with { Open = true })); } catch { } });
        };
        _tray.BalloonTipClosed += (_, _) => { _balloonView = null; _balloonUpdate = null; };
        FormClosing += (_, e) =>
        {
            if (_quitting || e.CloseReason != CloseReason.UserClosing || !_cfg.TrayOnClose) return;
            e.Cancel = true;
            WindowState = FormWindowState.Minimized;   // entra en reposo (ver SetRestingAsync)
            Hide();
            if (!_cfg.TrayHintShown)
            {
                _cfg.TrayHintShown = true; _cfg.Save();
                var l = Tr.Lang(_cfg);
                _tray!.ShowBalloonTip(6000, Canal.Nombre, Tr.T("hint", l), ToolTipIcon.Info);
            }
        };
        FormClosed += (_, _) => { _showWait?.Unregister(null); _showEvent?.Dispose(); if (_tray is not null) { _tray.Visible = false; _tray.Dispose(); } };
    }

    void ShowFromTray(string? view = null)
    {
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        // Al arrancar con Windows la ventana se esconde sin minimizarse, así que el Resize de arriba no la despierta:
        // sin esto se abría en negro (WebView escondida y suspendida). Visto en VigiaLab tras reiniciar.
        _ = SetRestingAsync(false);
        // y una segunda mirada al segundo y medio, por si la página tardó en despertar (abrir Vigia otra vez
        // estando minimizada la dejaba en negro en una laptop)
        _ = Task.Delay(1500).ContinueWith(_ => { try { if (!IsDisposed) BeginInvoke(EnsureAwake); } catch { } });
        if (_restorePath is null) Activate();   // la prueba --restore-test no se pone delante de lo que estés usando
        UpdateIfStale();
        if (view is not null)
            _ = _web.CoreWebView2?.ExecuteScriptAsync($"document.querySelector('.nav[data-view=\"{view}\"]')?.click()");
    }

    void Notify(string text, bool ok = true)
    {
        _balloonUpdate = null;
        _tray?.ShowBalloonTip(5000, Canal.Nombre, text, ok ? ToolTipIcon.Info : ToolTipIcon.Warning);
    }

    /// <summary>¿La persona está viendo la ventana? Si no (bandeja, minimizada), la versión nueva se avisa con Windows.</summary>
    bool UserSeesWindow => Visible && !_resting && WindowState != FormWindowState.Minimized && Opacity > 0;

    /// <summary>
    /// Versión nueva con Vigia en la bandeja (lo normal tras iniciar Windows): la ventana «Reiniciar para actualizar»,
    /// igual que la de Bitwarden, una vez por versión y sesión. Con algo a pantalla completa espera (cada 5 min, como
    /// mucho 3 h): nunca sale encima de un juego. «Reiniciar» hace lo mismo que «Actualizar ahora» (Vigia se cierra,
    /// el instalador baja la versión, comprueba su firma y la vuelve a abrir); «Más tarde» no hace nada hasta la
    /// próxima vez que arranque Windows. Antes de que se pulse, no se baja nada.
    /// </summary>
    async Task NotifyUpdateAsync(UpdateInfo u)
    {
        if (!Updates.ShouldNotify(u, UserSeesWindow, _updNotified) || _tray is null) return;
        _updNotified = u.Latest;
        if (AutoStart.Busy()) UiMessage.Note($"actualizaciones: aviso de la versión {u.Latest} en espera: hay algo a pantalla completa");
        for (var i = 0; AutoStart.Busy(); i++)
        {
            if (i >= 36) { _updNotified = null; return; }   // no se pudo: en la próxima consulta lo intenta otra vez
            await Task.Delay(TimeSpan.FromMinutes(5));
        }
        if (IsDisposed || _tray is null || UserSeesWindow) return;   // la abrió mientras: ya lo ve en Novedades
        UiMessage.Note($"actualizaciones: «Reiniciar para actualizar» de la versión {u.Latest}");
        var restart = UpdateDialog.Ask(u.Latest!, Tr.Lang(_cfg));
        UiMessage.Note("actualizaciones: " + (restart ? "pulsó «Reiniciar»" : "pulsó «Más tarde»"));
        if (restart && !IsDisposed) await RunUpdateAsync(fromDialog: true);
    }

    /// <summary>«Actualizar ahora» en la ventana y «Reiniciar» en la de «Reiniciar para actualizar»: abre el instalador,
    /// que espera a que Vigia se cierre, la actualiza y la vuelve a abrir. Si no se puede, lo dice en Vigia.</summary>
    internal async Task RunUpdateAsync(bool fromDialog = false)
    {
        UpdateInfo? fail;
        if (!Updates.UpdatesAllowed) fail = Updates.DevInfo();   // Vigia Dev (también la prueba con VIGIA_TEST_UPDATE_TAG) no se actualiza
        else
        {
            var (pp, perr) = await Updates.PreparePuenteAsync();
            if (perr is null && Updates.StartPuente(path: pp)) { _quitting = true; Close(); return; }   // salir de verdad, no a la bandeja
            fail = (await Updates.CheckAsync()) with { Error = perr ?? "No pude abrir el instalador de Vigia." };
        }
        if (IsDisposed) return;
        if (!fromDialog) { Send("update", fail); return; }
        // venía de la bandeja: se abre Vigia en Novedades para que se vea qué pasó
        ShowFromTray();
        _ = Task.Delay(1200).ContinueWith(_ => { try { if (!IsDisposed) BeginInvoke(() => Send("update", fail with { Open = true })); } catch { } });
    }
    UpdateInfo? _balloonUpdate;
    string? _updNotified;

    /// <summary>
    /// Repaso único tras iniciar sesión (solo cuando Vigia arrancó con Windows). Espera 2 min a que el PC se calme;
    /// si hay algo a pantalla completa vuelve a mirar cada 5 min (como mucho 3 h) y, si sigue, lo deja para la próxima.
    /// </summary>
    async Task ReviewAfterLogonAsync()
    {
        await Task.Delay(TimeSpan.FromMinutes(2));
        for (var i = 0; AutoStart.Busy(); i++)
        {
            if (i >= 36) return;
            await Task.Delay(TimeSpan.FromMinutes(5));
        }
        AutoStart.Check r;
        try { r = await Task.Run(AutoStart.Review); } catch { return; }
        if (_tray is null || IsDisposed) return;
        var parts = new List<string>();
        if (r.NewItems.Count > 0)
            parts.Add(r.NewItems.Count == 1 ? $"«{r.NewItems[0].Name}» arranca ahora con Windows." : $"{r.NewItems.Count} programas nuevos arrancan con Windows.");
        if (r.Undone.Count > 0)
            parts.Add(r.Undone.Count == 1 ? $"Se deshizo un ajuste de Vigia: {r.Undone[0].Title}." : $"Se deshicieron {r.Undone.Count} ajustes de Vigia (quizá una actualización de Windows).");
        if (parts.Count == 0) return;
        _balloonView = r.NewItems.Count > 0 ? "startup" : "tweaks"; _balloonUpdate = null;
        _tray.ShowBalloonTip(8000, Canal.Nombre, string.Join(" ", parts) + " Toca para verlo.", ToolTipIcon.Info);
    }
    string? _balloonView;

    /// <summary>Arma el menú en el momento de abrirlo: así la resolución y la RAM salen como están ahora.</summary>
    internal void BuildMenu(ContextMenuStrip m, string l)
    {
        m.Items.Clear();
        var c = Tr.Culture(l);
        string head = Canal.Nombre;
        try { var ms = Memory.Status(); head = $"{Canal.Nombre}  ·  RAM {ms.UsedGb.ToString("0.0", c)} / {ms.TotalGb.ToString("0", c)} GB ({ms.LoadPct} %)"; } catch { }
        m.Items.Add(new ToolStripMenuItem(head) { Enabled = false });
        m.Items.Add(new ToolStripSeparator());

        var open = new ToolStripMenuItem(Tr.T("open", l), null, (_, _) => ShowFromTray());
        open.Font = new Font(open.Font, FontStyle.Bold);
        m.Items.Add(open);
        m.Items.Add(new ToolStripSeparator());

        m.Items.Add(new ToolStripMenuItem(Tr.T("optimize", l), null, async (_, _) => await QuickOptimizeAsync(l)) { Enabled = !_trayBusy, ToolTipText = Tr.T("optimizeTip", l) });
        m.Items.Add(new ToolStripMenuItem(Tr.T("freeRam", l), null, async (_, _) => await QuickFreeAsync(l)) { Enabled = !_trayBusy });

        // resolución: las normales y las estiradas que ofrece la pantalla a su frecuencia, más «volver a la normal»
        var res = new ToolStripMenuItem(Tr.T("stretch", l));
        try
        {
            var st = Display.Status();
            var nat = st.Saved ?? st.Native;
            // primero las normales (sin la tuya, que es «Volver a la normal») y luego las estiradas
            var normals = nat is null ? [] : st.Options.Where(o => Display.SameShape(o, nat) && (o.Width != nat.Width || o.Height != nat.Height)).Take(4).ToList();
            var stretched = st.Options.Except(normals).Where(o => nat is null || !Display.SameShape(o, nat)).Take(8).ToList();
            void Add(DisplayMode o)
            {
                var mode = o;
                var on = st.Stretched && st.Current is { } cur && cur.Width == o.Width && cur.Height == o.Height;
                res.DropDownItems.Add(new ToolStripMenuItem($"{o.Width} × {o.Height}  ·  {o.Hz} Hz", null, (_, _) => QuickStretch(mode, l)) { Checked = on, Enabled = !on });
            }
            normals.ForEach(Add);
            if (normals.Count > 0 && stretched.Count > 0) res.DropDownItems.Add(new ToolStripSeparator());
            stretched.ForEach(Add);
            if (normals.Count + stretched.Count == 0) res.DropDownItems.Add(new ToolStripMenuItem(Tr.T("noModes", l)) { Enabled = false });
            res.DropDownItems.Add(new ToolStripSeparator());
            var back = st.Saved ?? st.Native;
            res.DropDownItems.Add(new ToolStripMenuItem(Tr.T("normal", l) + (back is null ? "" : $"  ({back.Width} × {back.Height})"), null, (_, _) => QuickRestoreDisplay(l)) { Enabled = st.Stretched });
            if (st.Stretched) res.Text += $"  ({st.Current?.Width} × {st.Current?.Height})";
        }
        catch { res.Enabled = false; }
        m.Items.Add(res);

        m.Items.Add(new ToolStripMenuItem(Tr.T("undo", l), null, async (_, _) => await QuickUndoAsync(l)) { Enabled = !_trayBusy });
        m.Items.Add(new ToolStripSeparator());

        var go = new ToolStripMenuItem(Tr.T("goTo", l));
        foreach (var (view, key) in new[] { ("monitor", "vMonitor"), ("mem", "vMem"), ("tweaks", "vTweaks"), ("startup", "vStartup"), ("tools", "vTools"), ("backups", "vBackups"), ("settings", "vSettings") })
            go.DropDownItems.Add(new ToolStripMenuItem(Tr.T(key, l), null, (_, _) => ShowFromTray(view)));
        m.Items.Add(go);

        var auto = new ToolStripMenuItem(string.Format(Tr.T("auto", l), _cfg.MemAutoThreshold)) { Checked = _cfg.MemAuto };
        auto.Click += (_, _) =>
        {
            _cfg.MemAuto = !_cfg.MemAuto; _cfg.Save();
            Send("settings", new { cfg = _cfg, lab = Tweaks.Lab });
        };
        m.Items.Add(auto);
        m.Items.Add(new ToolStripSeparator());
        m.Items.Add(new ToolStripMenuItem(Tr.T("quit", l), null, (_, _) => { _quitting = true; Close(); }));
    }

    async Task QuickFreeAsync(string l)
    {
        _trayBusy = true;
        try
        {
            var r = await Task.Run(() => Memory.Free(MemOptions.Safe));
            Send("memFreed", r);
            Notify(string.Format(Tr.T("freed", l), Gb(r.CacheDroppedMb, l), Gb(r.Before.FreeGb * 1024, l), Gb(r.After.FreeGb * 1024, l)));
        }
        catch (Exception e) { Notify(e.Message, false); }
        finally { _trayBusy = false; }
    }

    /// <summary>Optimizar rápido: liberar la RAM y pasar TRIM a los SSD. No borra archivos ni toca ajustes de Windows.</summary>
    async Task QuickOptimizeAsync(string l)
    {
        _trayBusy = true;
        try
        {
            Notify(Tr.T("optimizing", l));
            var r = await Task.Run(() => Memory.Free(MemOptions.Safe));
            Send("memFreed", r);
            // con un juego abierto no se pasa TRIM: el disco trabaja un rato y puede dar tirones
            var ssd = AutoStart.Busy() ? [] : (await Task.Run(() => Optimize.Status(false))).Volumes.Where(v => v.Media == "SSD").Select(v => v.Letter).ToList();
            var ok = new List<string>();
            foreach (var letter in ssd)
                if ((await Optimize.RunAsync(letter, _ => { })).Ok) ok.Add(letter);
            var trim = ok.Count > 0 ? string.Format(Tr.T("trimmed", l), string.Join(" ", ok)) : "";
            Notify(string.Format(Tr.T("optimized", l), Gb(r.CacheDroppedMb, l), Gb(r.Before.FreeGb * 1024, l), Gb(r.After.FreeGb * 1024, l)) + trim);
        }
        catch (Exception e) { Notify(e.Message, false); }
        finally { _trayBusy = false; }
    }

    void QuickStretch(DisplayMode mode, string l)
    {
        var r = Display.Stretch(mode.Width, mode.Height);
        Send("display", Display.Status());
        if (!r.Ok) { Notify(r.Message, false); return; }
        // igual que en la ventana: 15 s para confirmar o vuelve sola (por si la pantalla se queda en negro)
        if (!KeepDialog.Ask(Tr.T("keepQ", l), Tr.T("keep", l), Tr.T("revert", l), 15))
        {
            var b = Display.Restore();
            Send("display", Display.Status());
            if (!b.Ok) Notify(b.Message, false);
        }
    }

    void QuickRestoreDisplay(string l)
    {
        var r = Display.Restore();
        Send("display", Display.Status());
        if (!r.Ok) Notify(r.Message, false);
    }

    async Task QuickUndoAsync(string l)
    {
        var last = (await Task.Run(Backups.List)).FirstOrDefault(b => b.RestoredAt is null && b.Kind != Backups.OriginalId);
        if (last is null) { Notify(Tr.T("noBackup", l)); return; }
        var q = string.Format(Tr.T("undoQ", l), last.Title, last.At);
        if (MessageBox.Show(q, Canal.Nombre, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
        _trayBusy = true;
        try
        {
            var r = await Task.Run(() => Backups.Restore(last.Id));
            Send("backupDone", r);
            Send("backups", await Task.Run(Backups.List));
            Notify(r.Ok ? string.Format(Tr.T("undone", l), last.Title) : r.Message, r.Ok);
        }
        finally { _trayBusy = false; }
    }

    static string Gb(double mb, string l) => mb >= 1024
        ? (mb / 1024).ToString("0.0", Tr.Culture(l)) + " GB"
        : mb.ToString("0", Tr.Culture(l)) + " MB";

    /// <summary>Para --tray-dump: el menú tal como sale en cada idioma, sin mostrar nada.</summary>
    internal static string Dump(MainForm f)
    {
        var sb = new System.Text.StringBuilder();
        foreach (var l in Tr.Langs)
        {
            using var m = new ContextMenuStrip();
            f.BuildMenu(m, l);
            sb.AppendLine($"[{l}]");
            void Walk(ToolStripItemCollection items, string pad)
            {
                foreach (ToolStripItem i in items)
                {
                    if (i is ToolStripSeparator) { sb.AppendLine(pad + "----"); continue; }
                    var mi = i as ToolStripMenuItem;
                    sb.AppendLine($"{pad}{(mi?.Checked == true ? "[x] " : "")}{i.Text}{(i.Enabled ? "" : "  (gris)")}");
                    if (mi is { HasDropDownItems: true }) Walk(mi.DropDownItems, pad + "    ");
                }
            }
            Walk(m.Items, "  ");
        }
        return sb.ToString();
    }
}

/// <summary>Ventanita «¿Se ve bien?» con cuenta atrás: si nadie contesta, devuelve false y se vuelve a la resolución de antes.</summary>
sealed class KeepDialog : Form
{
    public static bool Ask(string question, string keep, string revert, int seconds)
    {
        using var f = new KeepDialog(question, keep, revert, seconds);
        return f.ShowDialog() == DialogResult.OK;
    }

    KeepDialog(string question, string keep, string revert, int seconds)
    {
        Text = Canal.Nombre; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen; TopMost = true; ShowInTaskbar = true;
        AutoSize = true; AutoSizeMode = AutoSizeMode.GrowAndShrink; Padding = new Padding(18);
        BackColor = Color.FromArgb(22, 24, 30); ForeColor = Color.FromArgb(228, 230, 236);
        Font = new Font("Segoe UI", 10f);
        var lbl = new Label { Text = question, AutoSize = true, MaximumSize = new Size(380, 0), Margin = new Padding(0, 0, 0, 14) };
        var bKeep = new Button { Text = keep, DialogResult = DialogResult.OK, AutoSize = true, FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(56, 104, 214), ForeColor = Color.White };
        var bBack = new Button { Text = $"{revert} ({seconds})", DialogResult = DialogResult.Cancel, AutoSize = true, FlatStyle = FlatStyle.Flat };
        bKeep.FlatAppearance.BorderSize = 0;
        var row = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.LeftToRight, WrapContents = false };
        row.Controls.AddRange([bKeep, bBack]);
        var col = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.TopDown, WrapContents = false };
        col.Controls.AddRange([lbl, row]);
        Controls.Add(col);
        AcceptButton = bKeep; CancelButton = bBack;
        var left = seconds;
        var t = new System.Windows.Forms.Timer { Interval = 1000 };
        t.Tick += (_, _) =>
        {
            left--; bBack.Text = $"{revert} ({left})";
            if (left <= 0) { t.Stop(); DialogResult = DialogResult.Cancel; }
        };
        Shown += (_, _) => { t.Start(); Activate(); };
        FormClosed += (_, _) => t.Dispose();
    }
}

/// <summary>Textos del menú de la bandeja (ES/EN/PT/FR/DE). Los de la ventana viven en wwwroot/i18n.</summary>
static class Tr
{
    public static readonly string[] Langs = ["es", "en", "pt", "fr", "de"];

    public static string Lang(Settings s)
    {
        var l = s.Lang is { Length: 2 } x && Langs.Contains(x) ? x : CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        return Langs.Contains(l) ? l : "en";
    }

    public static CultureInfo Culture(string l) => CultureInfo.GetCultureInfo(l switch
    {
        "es" => "es-ES", "pt" => "pt-BR", "fr" => "fr-FR", "de" => "de-DE", _ => "en-US",
    });

    public static string T(string key, string l)
    {
        if (!S.TryGetValue(key, out var v)) return key;
        var i = Array.IndexOf(Langs, l);
        return v[i < 0 ? 1 : i];
    }

    static readonly Dictionary<string, string[]> S = new()
    {
        ["pickGame"] = ["Elige el .exe del juego", "Pick the game's .exe", "Escolha o .exe do jogo", "Choisissez le .exe du jeu", "Wähle die .exe des Spiels"],
        ["pickGameFilter"] = ["Juego (*.exe)|*.exe", "Game (*.exe)|*.exe", "Jogo (*.exe)|*.exe", "Jeu (*.exe)|*.exe", "Spiel (*.exe)|*.exe"],
        ["open"] = ["Abrir Vigia", "Open Vigia", "Abrir o Vigia", "Ouvrir Vigia", "Vigia öffnen"],
        ["msWinTitle10"] = ["Bajar Windows 10 de Microsoft", "Get Windows 10 from Microsoft", "Baixar o Windows 10 da Microsoft", "Télécharger Windows 10 chez Microsoft", "Windows 10 bei Microsoft holen"],
        ["msWinTitle"] = ["Bajar Windows 11 de Microsoft", "Get Windows 11 from Microsoft", "Baixar o Windows 11 da Microsoft", "Télécharger Windows 11 chez Microsoft", "Windows 11 bei Microsoft holen"],
        ["optimize"] = ["Optimizar ahora", "Optimize now", "Otimizar agora", "Optimiser maintenant", "Jetzt optimieren"],
        ["optimizeTip"] = ["Libera la RAM y pasa TRIM a los SSD. No borra archivos.", "Frees RAM and runs TRIM on SSDs. Deletes no files.", "Libera a RAM e faz TRIM nos SSD. Não apaga arquivos.", "Libère la RAM et lance TRIM sur les SSD. Ne supprime aucun fichier.", "Gibt RAM frei und führt TRIM auf SSDs aus. Löscht keine Dateien."],
        ["freeRam"] = ["Liberar memoria", "Free memory", "Liberar memória", "Libérer la mémoire", "Speicher freigeben"],
        ["stretch"] = ["Resolución", "Resolution", "Resolução", "Résolution", "Auflösung"],
        ["noModes"] = ["La pantalla no ofrece ninguna", "Your display offers none", "A tela não oferece nenhuma", "L'écran n'en propose aucune", "Der Bildschirm bietet keine an"],
        ["normal"] = ["Volver a la normal", "Back to normal", "Voltar ao normal", "Revenir à la normale", "Zurück zur normalen"],
        ["undo"] = ["Deshacer último cambio…", "Undo last change…", "Desfazer última alteração…", "Annuler la dernière modification…", "Letzte Änderung rückgängig…"],
        ["goTo"] = ["Ir a", "Go to", "Ir para", "Aller à", "Gehe zu"],
        ["vMonitor"] = ["Monitor", "Monitor", "Monitor", "Moniteur", "Monitor"],
        ["vMem"] = ["Memoria", "Memory", "Memória", "Mémoire", "Speicher"],
        ["vTweaks"] = ["Ajustes", "Tweaks", "Ajustes", "Réglages", "Optimierungen"],
        ["vStartup"] = ["Inicio de Windows", "Windows startup", "Inicialização do Windows", "Démarrage de Windows", "Windows-Autostart"],
        ["vTools"] = ["Herramientas", "Tools", "Ferramentas", "Outils", "Werkzeuge"],
        ["vBackups"] = ["Copias de seguridad", "Backups", "Backups", "Sauvegardes", "Sicherungen"],
        ["vSettings"] = ["Configuración", "Settings", "Configurações", "Paramètres", "Einstellungen"],
        ["auto"] = ["Liberar sola al {0} %", "Auto-free at {0} %", "Liberar sozinha em {0} %", "Libérer seule à {0} %", "Automatisch freigeben bei {0} %"],
        ["quit"] = ["Salir de Vigia", "Quit Vigia", "Sair do Vigia", "Quitter Vigia", "Vigia beenden"],
        ["hint"] = ["Vigia sigue aquí, en reposo. Clic derecho en el icono para las acciones rápidas.", "Vigia is still here, resting. Right-click the icon for quick actions.", "O Vigia continua aqui, em repouso. Clique com o botão direito no ícone para ações rápidas.", "Vigia est toujours là, au repos. Clic droit sur l'icône pour les actions rapides.", "Vigia läuft im Ruhezustand weiter. Rechtsklick auf das Symbol für Schnellaktionen."],
        ["freed"] = ["Caché en espera soltada: {0}. Libre {1} → {2}.", "Standby cache released: {0}. Free {1} → {2}.", "Cache em espera liberado: {0}. Livre {1} → {2}.", "Cache en attente libéré : {0}. Libre {1} → {2}.", "Standby-Cache freigegeben: {0}. Frei {1} → {2}."],
        ["optimizing"] = ["Optimizando: memoria y TRIM de los SSD…", "Optimizing: memory and SSD TRIM…", "Otimizando: memória e TRIM dos SSD…", "Optimisation : mémoire et TRIM des SSD…", "Optimiere: Speicher und SSD-TRIM…"],
        ["optimized"] = ["Listo. Caché en espera soltada: {0}, libre {1} → {2}.", "Done. Standby cache released: {0}, free {1} → {2}.", "Pronto. Cache em espera liberado: {0}, livre {1} → {2}.", "Terminé. Cache en attente libéré : {0}, libre {1} → {2}.", "Fertig. Standby-Cache freigegeben: {0}, frei {1} → {2}."],
        ["trimmed"] = [" TRIM en {0}.", " TRIM on {0}.", " TRIM em {0}.", " TRIM sur {0}.", " TRIM auf {0}."],
        ["keepQ"] = ["¿Se ve bien? Si no contestas, la pantalla vuelve sola a como estaba.", "Does it look right? If you don't answer, the display goes back on its own.", "Está tudo certo? Se você não responder, a tela volta sozinha.", "L'affichage est correct ? Sans réponse, l'écran revient tout seul.", "Sieht es gut aus? Ohne Antwort stellt sich der Bildschirm selbst zurück."],
        ["keep"] = ["Mantener", "Keep", "Manter", "Garder", "Behalten"],
        ["revert"] = ["Volver", "Revert", "Voltar", "Revenir", "Zurück"],
        ["noBackup"] = ["No hay ningún cambio que deshacer.", "There's nothing to undo.", "Não há nada para desfazer.", "Rien à annuler.", "Nichts rückgängig zu machen."],
        ["undoQ"] = ["¿Deshacer «{0}» ({1})?", "Undo \"{0}\" ({1})?", "Desfazer \"{0}\" ({1})?", "Annuler « {0} » ({1}) ?", "„{0}“ ({1}) rückgängig machen?"],
        // «Reiniciar para actualizar» (UpdateDialog): en inglés, las mismas palabras que la ventana de Bitwarden
        ["updRestartTitle"] = ["Reiniciar para actualizar", "Restart to update", "Reiniciar para atualizar", "Redémarrer pour mettre à jour", "Neu starten zum Aktualisieren"],
        ["updRestartText"] = ["La versión {0} está lista para instalar. Debes reiniciar la aplicación para completar la instalación. ¿Quieres reiniciar y actualizar ahora?",
            "Version {0} is ready to install. You must restart the application to complete the installation. Do you want to restart and update now?",
            "A versão {0} está pronta para instalar. Você precisa reiniciar o aplicativo para concluir a instalação. Deseja reiniciar e atualizar agora?",
            "La version {0} est prête à être installée. Tu dois redémarrer l'application pour terminer l'installation. Veux-tu redémarrer et mettre à jour maintenant ?",
            "Version {0} ist bereit zur Installation. Du musst die Anwendung neu starten, um die Installation abzuschließen. Möchtest du jetzt neu starten und aktualisieren?"],
        ["updRestart"] = ["Reiniciar", "Restart", "Reiniciar", "Redémarrer", "Neu starten"],
        ["updLater"] = ["Más tarde", "Later", "Mais tarde", "Plus tard", "Später"],
        ["undone"] = ["Deshecho: {0}.", "Undone: {0}.", "Desfeito: {0}.", "Annulé : {0}.", "Rückgängig gemacht: {0}."],
    };
}
