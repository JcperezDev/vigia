using System.Text.Json;
using BiosIfr;

namespace Vigia;

public sealed partial class BiosSetup
{
    // Todas las lecturas y escrituras de esta batería van al falso.
    sealed class FakeFirmware : IFirmwareVars
    {
        public byte[] Bytes = new byte[32];
        public uint Attributes = 7;
        public int Reads, Writes;
        public Action<FakeFirmware>? BeforeRead { get; set; }
        public Action<FakeFirmware>? AfterWrite;
        public Func<string, Guid, byte[]?>? Others;
        public List<string> OtherReads = [];
        public byte[]? ReadOther(string name, Guid guid) { OtherReads.Add(name); return Others?.Invoke(name, guid); }
        public FirmwareVariable Read() { Reads++; BeforeRead?.Invoke(this); return new((byte[])Bytes.Clone(), Attributes); }
        public bool Protected;
        public void Write(byte[] bytes, uint attributes) { Writes++; if (Protected) throw new System.ComponentModel.Win32Exception(19); Bytes = (byte[])bytes.Clone(); Attributes = attributes; AfterWrite?.Invoke(this); }
    }
    public static string SelfTest()
    {
        var log = new List<string>();
        void Test(string name, Action action)
        {
            try { action(); log.Add("OK   BIOS: " + name); }
            catch (Exception e) { log.Add("FAIL BIOS: " + name + ": " + e.Message); }
        }
        static void Check(bool ok) { if (!ok) throw new InvalidOperationException("protección incumplida"); }
        var root = Path.Combine(Path.GetTempPath(), "vigia-bios-test-" + Guid.NewGuid().ToString("N"));
        var machine = new BiosIdentity("MS-7D75", "1.R3", true, "AMD Ryzen 9 9900X");
        EmbeddedCatalog Fixture(params Question[] extras)
        {
            var f = new FormSet { Guid = Guid.NewGuid(), Name = "Prueba", Source = "falso" };
            f.VarStores.Add(new(1, "Setup", SetupIdentity.Guid, 32, "buffer"));
            f.Questions.Add(Q(1, 0, "Re-Size BAR Support"));
            f.Questions.Add(Q(2, 1, "Above 4G Decoding"));
            f.Questions.Add(Q(3, 2, "EXPO", form: "Overclocking", on: "Profile 1"));
            f.Questions.AddRange(extras);
            var c = new Catalog { ImageSha256 = new string('a', 64) }; c.FormSets.Add(f);
            return EmbeddedCatalog.From(c, "MS-7D75", "1.R3", 32);
        }
        static Question Q(ushort id, int offset, string name, string kind = "OneOf", string form = "PCIe", Condition[]? conditions = null, string on = "Enabled")
        {
            var q = new Question { Name = name, Help = "Ayuda del firmware", Form = form, FormId = 1, Id = id, VarStoreId = 1,
                Offset = offset, Size = 1, Kind = kind, Conditions = conditions ?? [] };
            q.Options.Add(new("Disabled", 0, 0, 0, [])); q.Options.Add(new(on, 1, 0, 0, []));
            q.Defaults.Add(new(0, 0, "prueba")); return q;
        }
        (BiosSetup Service, FakeFirmware Fake, BiosSetupView View) Start(EmbeddedCatalog? fixture = null, BiosIdentity? m = null)
        {
            var fake = new FakeFirmware();
            var service = new BiosSetup(fake, () => m ?? machine, fixture ?? Fixture(), Path.Combine(root, Guid.NewGuid().ToString("N")), () => "on");
            return (service, fake, service.Get());
        }
        static BiosChange Change(BiosSetupView v, int offset = 0, ulong value = 1) => new(v.Settings.Single(r => r.Data.Offset == offset).Id, value);
        try
        {
            Test("placa fuera del catálogo: AMD también recibe la guía de dónde se cambia", () =>
            {
                var amd = new BiosIdentity("A520M PRO-VH (MS-7C96)", "A.E0", true, "AMD Ryzen 5 5600G");
                var fw = new FakeFirmware();
                var view = new BiosSetup(fw, () => amd, LoadCatalog(), Path.GetTempPath()).Get();
                Check(!view.Available && !view.Writable && view.Message == Unsupported && view.Settings.Length == 0 && fw.Reads == 0 && fw.Writes == 0);
                Check(view.Guidance.SequenceEqual([AmdGuide]));
                Check(Guide(amd with { Cpu = "Intel Core i5" }).SequenceEqual([IntelGuide]));
            });
            Test("BitLocker sin administrador: si WMI se niega, se lee como el Explorador", () =>
            {
                Check(ReadBitLocker(() => null, () => 2) == "off" && ReadBitLocker(() => null, () => 1) == "on");
                Check(ReadBitLocker(() => null, () => 5) == "on" && ReadBitLocker(() => null, () => 3) == "on");
                Check(ReadBitLocker(() => null, () => null) == "unknown" && ReadBitLocker(() => null, () => 99) == "unknown");
                Check(ReadBitLocker(() => "on", () => 2) == "on");               // como administrador manda WMI
                Check(BitLockerShell.ForBios(BitLockerShell.Read("C:")) != "unknown");   // en este PC se puede leer
            });
            Test("BitLocker en Windows sin su controlador: si WMI y el Explorador no saben, es «apagado», no un aviso", () =>
            {
                Check(ReadBitLocker(() => null, () => null, () => true) == "off");    // sin fvevol, C: no puede estar cifrado
                Check(ReadBitLocker(() => null, () => null, () => false) == "unknown"); // con controlador y sin dato: se avisa
                Check(ReadBitLocker(() => "on", () => null, () => true) == "on" && ReadBitLocker(() => null, () => 1, () => true) == "on");
                Check(!NoBitLockerDriver());                                             // este PC tiene el controlador
            });
            Test("catálogo embebido: identidad, 1965 ajustes y roundtrip del evaluador", () =>
            {
                var real = LoadCatalog(); var loaded = JsonSerializer.Deserialize<EmbeddedCatalog>(JsonSerializer.Serialize(real, EmbeddedCatalog.Json), EmbeddedCatalog.Json)!;
                Check(real.Board == "MS-7D75" && real.Version == "1.R3" && real.SetupSize == 3054 && real.Settings.Length == 1965);
                Check(real.ImageSha256 == "f2700469623a80c9ea4a83bcecf545fefe722e838b148c333516e75eff4a82b4");
                var a = real.ToCatalog().ReadSettings(new byte[3054]); var b = loaded.ToCatalog().ReadSettings(new byte[3054]);
                Check(a.Count == 1965 && a.Select(x => (x.Current, x.Visible, x.Selectable, x.Options.Length)).SequenceEqual(b.Select(x => (x.Current, x.Visible, x.Selectable, x.Options.Length))));
                Check(b.Any(x => x.Options.Length > 0 && x.Defaults.Length > 0));
            });
            Test("copia, atributos, SHA y solo bytes elegidos; restauración tras otra sesión", () =>
            {
                var (s, f, v) = Start(); for (int i = 3; i < f.Bytes.Length; i++) f.Bytes[i] = (byte)(i + 42);
                var expected = (byte[])f.Bytes.Clone(); expected[0] = 1; v = s.Get();
                var done = s.Apply(v.Token, [Change(v)], true);
                Check(done.Ok && done.Message == NextBoot && f.Writes == 1 && f.Bytes.SequenceEqual(expected) && f.Attributes == 7);
                var bytes = File.ReadAllBytes(Path.Combine(s.directory, done.Backup! + ".bin"));
                var meta = JsonSerializer.Deserialize<BiosBackup>(File.ReadAllText(Path.Combine(s.directory, done.Backup! + ".json")), Program.Json)!;
                Check(bytes.Length == 32 && bytes[0] == 0 && meta.Sha256 == Hash(bytes) && meta.Attributes == 7 && meta.ImageSha256 == s.embedded.ImageSha256);
                f.Bytes[30] = 81;
                var reopened = new BiosSetup(f, () => machine, FixtureFor(s), Path.GetDirectoryName(s.directory)!);
                Check(reopened.Get().Backups.Any(b => b.Id == done.Backup));
                Check(reopened.Undo(done.Backup!, true).Ok && f.Bytes[0] == 0 && f.Bytes[30] == 81 && f.Bytes[31] == 73);
            });
            Test("catálogo real con 3054 bytes simulados: listado completo sin firmware real", () =>
            {
                var fake = new FakeFirmware { Bytes = new byte[3054] };
                var service = new BiosSetup(fake, () => machine, LoadCatalog(), Path.Combine(root, "catalogo-real"));
                var view = service.Get();
                Check(view.Available && view.Settings.Length == 1965 && fake.Reads == 1 && fake.Writes == 0);
                Check(view.Settings.Where(r => r.Data.Kind == "Numeric").All(r => !r.Editable));
                Check(view.Settings.Select(r => r.Id).Distinct().Count() == 1965);
            });
            Test("la placa se reconoce con el nombre que da Windows, y no con otra parecida", () =>
            {
                bool Shown(string board) => new BiosSetup(new FakeFirmware { Bytes = new byte[3054] }, () => machine with { Board = board }, LoadCatalog(),
                    Path.Combine(root, Guid.NewGuid().ToString("N"))).Get().Available;
                Check(Shown("MAG B650 TOMAHAWK WIFI (MS-7D75)") && Shown("MS-7D75") && !Shown("MAG B650 (MS-7D751)") && !Shown("MS-7D75 (otra)") && !Shown("MAG B650 TOMAHAWK WIFI"));
            });
            Test("catálogo real: lo que va a la interfaz cabe de sobra por la tubería del ayudante", () =>
            {
                var view = new BiosSetup(new FakeFirmware { Bytes = new byte[3054] }, () => machine, LoadCatalog(), Path.Combine(root, Guid.NewGuid().ToString("N"))).Get();
                var json = JsonSerializer.Serialize(view, Program.Json);
                using var doc = JsonDocument.Parse(json);
                var first = doc.RootElement.GetProperty("settings")[0].GetProperty("data");
                Check(view.Available && System.Text.Encoding.UTF8.GetByteCount(json) < Elevation.MaxLine / 4 && first.TryGetProperty("name", out _)
                    && first.TryGetProperty("visible", out _) && !first.TryGetProperty("conditions", out _));
            });
            {
                var view = new BiosSetup(new FakeFirmware { Bytes = new byte[3054] }, () => machine, LoadCatalog(), Path.Combine(root, Guid.NewGuid().ToString("N"))).Get();
                var max = view.Settings.Where(r => BiosMax.Names.Contains(r.Info.Name.Trim(), StringComparer.OrdinalIgnoreCase)).ToArray();
                var shown = string.Join(" | ", max.Where(r => r.Info.Visible == "si").Select(r => $"{r.Info.Name.Trim()}: {(r.Menu is { } m ? string.Join(" → ", m) : "sin ruta")}").Distinct());
                Test($"catálogo real: ruta de menús de «Dejarla al máximo» ({shown})", () =>
                    Check(max.Length > 0 && max.Where(r => r.Info.Visible == "si").All(r => r.Menu is { Length: >= 1 })
                        && view.Settings.Where(r => !BiosMax.Names.Contains(r.Info.Name.Trim(), StringComparer.OrdinalIgnoreCase)).All(r => r.Menu is null)));
            }
            Test("variables auxiliares de la placa deciden qué se ve (solo lectura)", () =>
            {
                var aux = new Guid("48419251-dd85-4597-84b4-11182014adde");
                EmbeddedCatalog Aux()
                {
                    var f = new FormSet { Guid = Guid.NewGuid(), Name = "Prueba", Source = "falso" };
                    f.VarStores.Add(new(1, "Setup", SetupIdentity.Guid, 32, "buffer"));
                    f.VarStores.Add(new(2, "MsiOcInfoFlag", aux, 4, "buffer"));
                    f.Questions.Add(Q(1, 0, "Re-Size BAR Support", conditions: [new("suppressif", new("EqIdVal", 1, 50))]));
                    f.Questions.Add(new Question { Name = "", Help = "", Form = "ECO", FormId = 1, Id = 50, VarStoreId = 2, Offset = 0, Size = 1, Kind = "Numeric", Conditions = [] });
                    var c = new Catalog { ImageSha256 = new string('a', 64) }; c.FormSets.Add(f);
                    return EmbeddedCatalog.From(c, "MS-7D75", "1.R3", 32);
                }
                string Visible(byte? flag, out FakeFirmware fake)
                {
                    fake = new FakeFirmware { Others = (n, g) => flag is byte b && n == "MsiOcInfoFlag" && g == aux ? [b, 0, 0, 0] : null };
                    var v = new BiosSetup(fake, () => machine, Aux(), Path.Combine(root, Guid.NewGuid().ToString("N"))).Get();
                    return v.Settings.Single(r => r.Data.Name == "Re-Size BAR Support").Data.Visible;
                }
                Check(Visible(0, out var f0) == "si" && Visible(1, out _) == "no" && Visible(null, out _) == "desconocido");
                Check(f0.Writes == 0 && f0.OtherReads.SequenceEqual(["MsiOcInfoFlag"]));
            });
            Test("catálogo real: con las variables auxiliares casi todo deja de ser «sin confirmar»", () =>
            {
                int Unknown(bool withAux, out FakeFirmware fake)
                {
                    var stores = LoadCatalog().FormSets.SelectMany(f => f.VarStores).ToArray();
                    fake = new FakeFirmware { Bytes = new byte[3054], Others = (n, g) => withAux && stores.FirstOrDefault(s => s.Name == n && s.Guid == g) is { } s ? new byte[s.Size] : null };
                    var view = new BiosSetup(fake, () => machine, LoadCatalog(), Path.Combine(root, Guid.NewGuid().ToString("N"))).Get();
                    return view.Settings.Count(r => r.Data.Visible == "desconocido");
                }
                int without = Unknown(false, out _), with = Unknown(true, out var f);
                // medido con ceros: 1437 sin auxiliares, 213 con ellas (el filtro de menús de MSI ya oculta lo que la placa no enseña)
                Check(without > 1200 && with < 400 && with * 4 < without && f.Writes == 0 && !f.OtherReads.Contains("Setup") && f.OtherReads.Contains("SystemAccess"));
            });
            Test("SystemAccess: si Windows no la lee se toma como administrador; si se lee y dice usuario, todo en gris", () =>
            {
                bool Led(byte[]? access, out FakeFirmware fake)
                {
                    var stores = LoadCatalog().FormSets.SelectMany(f => f.VarStores).ToArray();
                    fake = new FakeFirmware { Bytes = new byte[3054], Others = (n, g) => n == "SystemAccess" ? access : stores.FirstOrDefault(s => s.Name == n && s.Guid == g) is { } s ? new byte[s.Size] : null };
                    var view = new BiosSetup(fake, () => machine, LoadCatalog(), Path.Combine(root, Guid.NewGuid().ToString("N"))).Get();
                    var led = view.Settings.Single(r => r.Data.Name == "Power LED" && r.Data.Form == "ACPI Settings").Data;
                    return led.Visible == "si" && led.Selectable == "si";
                }
                Check(Led(null, out var f1) && Led([0], out _) && !Led([1], out var f2) && f1.Writes == 0 && f2.Writes == 0);
            });
            {
                // con las variables auxiliares de la placa, como en el PC real: así los ajustes se ven y «Dejarla al máximo» tiene filas
                var stores = LoadCatalog().FormSets.SelectMany(f => f.VarStores).ToArray();
                var fake = new FakeFirmware { Bytes = new byte[3054], Others = (n, g) => stores.FirstOrDefault(s => s.Name == n && s.Guid == g) is { } s ? new byte[s.Size] : null };
                var service = new BiosSetup(fake, () => machine, LoadCatalog(), Path.Combine(root, Guid.NewGuid().ToString("N")));
                var view = service.Get();
                var items = BiosMax.For([], view, "MSI", true, false);
                var resumen = string.Join(" | ", items.Select(i => $"{i.Id}:{i.State}:{(i.Change is null ? i.Where is { Length: > 0 } ? "ruta" : "sin ruta" : "GUARDA")}"));
                Test($"la BIOS de este PC ya se sabe que protege Setup: se dice de entrada y no se ofrece guardar ({resumen})", () =>
            {
                // sin esto Vigia prometía «Vigia puede guardar por ti» en una placa que luego responde ERROR_WRITE_PROTECT
                Check(view.Available && !view.Writable && view.Message == BiosSetup.Protected && fake.Writes == 0);
                var mcr = view.Settings.First(r => r.Data.Name.Trim() == Mcr);
                Check(!service.Apply(view.Token, [new(mcr.Id, 1)], true).Ok && fake.Writes == 0);   // ni se intenta: no se toca el firmware
                var falta = items.Where(i => i.State == "todo").ToArray();
                Check(view.Settings.All(r => !r.Editable) && falta.Length > 0
                    && falta.All(i => i.Change is null && i.Where is { Length: > 0 }));   // en su lugar, la ruta del menú
                Check(items.All(i => i.Change is null));   // ni una sola fila ofrece guardar en esta placa
            });
            }
            Test("placa que protege Setup: no cambia nada, no deja copia, lo dice y no vuelve a intentarlo", () =>
            {
                var (s, f, v) = Start(Fixture(Q(4, 3, "Casilla", "CheckBox")));
                f.Protected = true; var before = (byte[])f.Bytes.Clone();
                var r = s.Apply(v.Token, [Change(v, 3)], true);
                var again = s.Get();
                Check(!r.Ok && r.Message == BiosSetup.Locked && !r.CanRestore && r.Backup is null && f.Bytes.SequenceEqual(before) && f.Writes == 1);
                Check(!again.Writable && again.Message == BiosSetup.Locked && again.Backups.Length == 0);
                Check(!s.Apply(again.Token, [Change(again, 3)], true).Ok && f.Writes == 1);
            });
            Test("EXPO no se bloquea aunque esté en Overclocking; el resto de Overclocking sí", () =>
                Check(!Blocked("EXPO", "Overclocking") && Blocked("DRAM Speed", "Overclocking") && Blocked("Ajuste", "AMD Overclocking")));
            Test("Memory Context Restore y Power Down: se abren con aviso; MCR solo con EXPO activo y recomendado solo en AMD", () =>
            {
                Check(!Blocked(Mcr, "Overclocking") && !Blocked(PowerDown, "Advanced DRAM Configuration") && !Blocked(PowerDown, "Memory OC Rule Settings"));
                Check(Blocked("Memory Context Restore Mode", "Overclocking") && Blocked("Ajuste", "Overclocking"));   // solo el nombre exacto
                var (s, f, v) = Start(Fixture(Q(4, 3, Mcr, form: "Overclocking"), Q(5, 4, PowerDown, form: "Advanced DRAM Configuration")));
                var mcr = v.Settings.Single(r => r.Data.Offset == 3); var pd = v.Settings.Single(r => r.Data.Offset == 4);
                Check(!mcr.Editable && mcr.Reason == NeedsExpo && !s.Apply(v.Token, [Change(v, 3)], true).Ok && f.Writes == 0);   // EXPO apagado
                Check(pd.Editable && pd.Recommended is null && pd.Risk == PowerDownRisk && mcr.Recommended is null && mcr.Risk == McrRisk);
                f.Bytes[2] = 1; var on = s.Get(); var mcrOn = on.Settings.Single(r => r.Data.Offset == 3);
                Check(mcrOn.Editable && mcrOn.Recommended == 1 && s.Apply(on.Token, [Change(on, 3)], true).Ok && f.Writes == 1 && f.Bytes[3] == 1);
                var (si, fi, _) = Start(Fixture(Q(4, 3, Mcr, form: "Overclocking")), machine with { Cpu = "Intel Core" });
                fi.Bytes[2] = 1; Check(si.Get().Settings.Single(r => r.Data.Offset == 3).Recommended is null);   // la recomendación de MCR es solo de AMD
            });
            foreach (var text in new[] { "msi LN2 Mode", "PCI_E1 Lanes Configuration", "Initiate Graphic Adapter" }) Test("bloqueado por su nombre, no solo por «ratio»: " + text, () =>
                Check(Blocked(text, "PCIe") && Blocked(text.Replace("Configuration", ""), "Settings")));
            foreach (var field in new[] { "placa", "versión", "UEFI" }) Test(field + " distinto: ni siquiera lee firmware", () =>
            {
                var m = field == "placa" ? machine with { Board = "MAG B650 TOMAHAWK WIFI (MS-7D76)" } : field == "versión" ? machine with { Version = "1.R4" } : machine with { Uefi = false };
                var (s, f, v) = Start(m: m); Check(!v.Available && f.Reads == 0 && !s.Apply(v.Token, [], true).Ok && f.Writes == 0);
            });
            Test("tamaño distinto impide ofrecer y escribir", () =>
            {
                var (s, f, _) = Start(); f.Bytes = new byte[31]; var v = s.Get(); Check(!v.Available && !s.Apply(v.Token, [], true).Ok && f.Writes == 0);
            });
            Test("incoherencia OneOf impide escribir", () =>
            {
                var (s, f, _) = Start(); f.Bytes[0] = 99; var v = s.Get(); Check(!v.Writable && !v.Settings[0].Editable && !s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 0);
            });
            Test("Numeric nunca editable aunque tenga opciones", () =>
            {
                var (s, f, v) = Start(Fixture(Q(4, 3, "Ajuste numérico", "Numeric")));
                Check(!v.Settings.Single(r => r.Data.Offset == 3).Editable && !s.Apply(v.Token, [Change(v, 3)], true).Ok && f.Writes == 0);
            });
            foreach (var text in new[] { "Secure Boot", "TPM", "TPM2", "fTPM", "Intel PTT", "PSP", "CSM", "Legacy", "Password", "Flash", "Update BIOS", "Erase", "Clear", "Reset", "Factory", "Boot Order", "Security", "IOMMU", "DMA", "VT-d", "SVM", "Windows Update", "PBO", "Curve Optimizer", "CPU Voltage",
                "NX Mode", "CPU Loadline Calibration Control", "CPU Over Current Protection", "CPU VRM Over Temperature Protection", "DigitALL Power", "PSS Support", "PPC Adjustment", "OC Explore Mode", "Software Inspection Workaround", "Chassis Intrusion", "PCI_E1 Gen Switch",
                "CPU Ratio", "CCD0 Core Control", "X3D Gaming Mode", "AVX512 Control", "Config TDP", "DRAM Speed", "FCLK Frequency", "Latency Killer", "Memory Try It", "A-XMP", "Overclocking",
                "PROCHOT Control", "TSME", "Data Scramble", "TDC Control", "EDC Control", "Core Performance Boost", "Core Watchdog Timer Enable", "L1 Stream HW Prefetcher", "AMD CBS" })
                foreach (bool inForm in new[] { false, true }) Test("bloqueado por " + (inForm ? "formulario: " : "nombre: ") + text, () =>
                {
                    var (s, f, v) = Start(Fixture(Q(4, 3, inForm ? "Ajuste" : text, form: inForm ? text : "PCIe")));
                    Check(Blocked(inForm ? "Ajuste" : text, inForm ? text : "PCIe") && !v.Settings.Single(r => r.Data.Offset == 3).Editable);
                    Check(!s.Apply(v.Token, [Change(v, 3)], true).Ok && f.Writes == 0);
                });
            Test("dupes visibles son ambiguos y bloquean escritura", () =>
            {
                var (s, f, v) = Start(Fixture(Q(4, 3, "Re-Size BAR Support")));
                Check(!v.Settings[0].Editable && !s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 0);
            });
            Test("dupe oculto permite exactamente una variante", () =>
            {
                var (s, _, v) = Start(Fixture(Q(4, 3, "Re-Size BAR Support", conditions: [new("suppressif", new("True", 1))])));
                Check(v.Settings[0].Editable && s.Apply(v.Token, [Change(v)], true).Ok);
            });
            Test("dupe de visibilidad desconocida también bloquea", () =>
            {
                var (s, f, v) = Start(Fixture(Q(4, 3, "Re-Size BAR Support", conditions: [new("suppressif", new("Unknown"))])));
                Check(!v.Settings[0].Editable && !s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 0);
            });
            foreach (var condition in new[] { "suppressif", "grayoutif", "disableif", "unknown" }) Test("condición " + condition + " bloquea el ajuste", () =>
            {
                var q = Q(4, 3, "Ajuste", conditions: [new(condition == "unknown" ? "suppressif" : condition, new(condition == "unknown" ? "Unknown" : "True", 1))]);
                var (s, f, v) = Start(Fixture(q)); Check(!v.Settings.Single(r => r.Data.Offset == 3).Editable && !s.Apply(v.Token, [Change(v, 3)], true).Ok && f.Writes == 0);
            });
            foreach (var kind in new[] { "suppressif", "grayoutif", "disableif", "unknown" }) Test("opción destino " + kind + " bloqueada", () =>
            {
                var q = Q(4, 3, "Ajuste"); q.Options[1] = q.Options[1] with { Conditions = [new(kind == "unknown" ? "suppressif" : kind, new(kind == "unknown" ? "Unknown" : "True", 1))] };
                var (s, f, v) = Start(Fixture(q)); Check(!s.Apply(v.Token, [Change(v, 3)], true).Ok && f.Writes == 0);
            });
            Test("casilla de riesgos obligatoria en backend", () =>
            {
                var (s, f, v) = Start(); Check(!s.Apply(v.Token, [Change(v)], false).Ok && f.Writes == 0);
            });
            Test("variable cambiada entre pantalla y escritura aborta con copia", () =>
            {
                var (s, f, v) = Start(); f.Bytes[31] = 1; var r = s.Apply(v.Token, [Change(v)], true);
                Check(!r.Ok && f.Writes == 0 && r.Backup is not null && File.Exists(Path.Combine(s.directory, r.Backup + ".bin")));
            });
            Test("atributos cambiados abortan", () =>
            {
                var (s, f, v) = Start(); f.Attributes = 3; Check(!s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 0);
            });
            Test("lectura justo antes de escribir detecta la carrera", () =>
            {
                var (s, f, v) = Start(); f.BeforeRead = x => { x.Bytes[20] = 4; };
                Check(!s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 0);
            });
            Test("relectura distinta se detecta y propone restaurar", () =>
            {
                var (s, f, v) = Start(); f.AfterWrite = x => x.Bytes[31] = 9; var r = s.Apply(v.Token, [Change(v)], true);
                Check(!r.Ok && r.CanRestore && r.Backup is not null && r.Message.Contains("relectura") && f.Writes == 1);
            });
            Test("deshacer no toca cuando otro cambió el valor", () =>
            {
                var (s, f, v) = Start(); var r = s.Apply(v.Token, [Change(v)], true); f.Bytes[0] = 0;
                Check(!s.Undo(r.Backup!, true).Ok && f.Writes == 1);
            });
            Test("deshacer también exige aceptar riesgos", () =>
            {
                var (s, f, v) = Start(); var r = s.Apply(v.Token, [Change(v)], true); Check(!s.Undo(r.Backup!, false).Ok && f.Writes == 1);
            });
            Test("token obsoleto y repetición rechazados", () =>
            {
                var (s, f, v) = Start(); Check(!s.Apply("inventado", [Change(v)], true).Ok);
                Check(s.Apply(v.Token, [Change(v)], true).Ok && !s.Apply(v.Token, [Change(v)], true).Ok && f.Writes == 1);
            });
            Test("recomendaciones AMD solo con valor real distinto, EXPO permitido", () =>
            {
                var (s, f, v) = Start(); Check(v.Settings.All(r => r.Recommended == 1) && v.BitLocker == "on" && v.Settings[2].Editable);
                Check(s.Apply(v.Token, v.Settings.Select(r => new BiosChange(r.Id, 1)).ToArray(), true).Ok);
                Check(s.Get().Settings.All(r => r.Recommended is null) && f.Writes == 1);
            });
            Test("Intel sin catálogo: texto orientativo y cero lecturas", () =>
            {
                var (_, f, v) = Start(m: machine with { Board = "Intel", Cpu = "Intel Core" });
                Check(!v.Available && v.Guidance.Count(g => g.Contains("XMP")) == 1 && v.Guidance.Contains(IntelGuide) && f.Reads == 0);
            });
            Test("CheckBox se puede cambiar", () =>
            {
                var (s, _, v) = Start(Fixture(Q(4, 3, "Casilla", "CheckBox"))); Check(s.Apply(v.Token, [Change(v, 3)], true).Ok);
            });
            Test("destino inventado, lista duplicada y ruta de copia inválida rechazados", () =>
            {
                var (s, f, v) = Start(); Check(!s.Apply(v.Token, [Change(v, value: 77)], true).Ok);
                Check(!s.Apply(v.Token, [Change(v), Change(v)], true).Ok && !s.Undo("../otra", true).Ok && f.Writes == 0);
            });
            Test("opción que no cabe en su tamaño y datos incompletos rechazados", () =>
            {
                var q = Q(4, 3, "Ajuste"); q.Options.Add(new("Fuera de tamaño", 256, 1, 0, []));
                var (s, f, v) = Start(Fixture(q));
                Check(!v.Settings.Single(r => r.Data.Offset == 3).Choices.Single(c => c.Value == 256).Allowed);
                Check(!s.Apply(v.Token, [Change(v, 3, 256)], true).Ok && !s.Apply(v.Token, [null!], true).Ok && f.Writes == 0);
                var done = s.Apply(v.Token, [Change(v)], true);
                File.WriteAllText(Path.Combine(s.directory, done.Backup! + ".json"), "null");
                Check(!s.Undo(done.Backup!, true).Ok && s.Get().Backups.Length == 0);
            });
            Test("copia manipulada no se restaura", () =>
            {
                var (s, f, v) = Start(); var r = s.Apply(v.Token, [Change(v)], true);
                File.WriteAllBytes(Path.Combine(s.directory, r.Backup! + ".bin"), new byte[2]); Check(!s.Undo(r.Backup!, true).Ok && f.Writes == 1);
            });
            Test("ruta de menús: desde la pestaña hasta el formulario; inalcanzable = null", () =>
            {
                var f = new FormSet { Guid = Guid.NewGuid(), Name = "Setup", Source = "falso" };
                f.Forms.AddRange([new(1, "Settings"), new(2, "Advanced"), new(3, "PCIe Subsystem Settings"), new(9, "Escondido")]);
                f.Links.AddRange([new(1, 2, "Advanced", []), new(2, 3, "PCIe Subsystem Settings", []), new(3, 2, "Volver", [])]);
                f.MenuRoots.Add(1);
                Check(MenuPath(f, 3) is ["Settings", "Advanced", "PCIe Subsystem Settings"] && MenuPath(f, 1) is ["Settings"] && MenuPath(f, 9) is null);
                f.MenuRoots.Clear(); Check(MenuPath(f, 3) is null);
            });
            // «Dejarla al máximo»: qué propone y qué deja escribir (BiosMax.For sobre el catálogo falso).
            Rig.Check RamWin(string level) => new("ram", level, "Velocidad de la RAM", level == "ok" ? "A 6000 MT/s." : "Sin dato.", null, null, null);
            Rig.Check BarWin(string level, string detail = "Activado.") => new("rebar", level, "Resizable BAR", detail, level == "warn" ? "Actívalo en la BIOS." : null, null, null);
            BiosMaxItem One(BiosMaxItem[] items, string id) => items.Single(i => i.Id == id);
            Test("máximo: todo apagado y placa que deja escribir → tres cambios y MCR para después", () =>
            {
                var (_, f, v) = Start(Fixture(Q(4, 3, Mcr, form: "Overclocking")));
                var m = BiosMax.For([RamWin("info"), BarWin("warn")], v, "Micro-Star International Co., Ltd.", true, true);
                Check(m.Select(i => i.Id).SequenceEqual(["ram", "rebar", "above4g", "mcr"]));
                Check(m.Take(3).All(i => i.State == "todo" && i.Change is { Value: 1 } && i.Where is null) && One(m, "mcr") is { State: "later", Change: null });
                Check(One(m, "ram").Change!.Id == v.Settings.Single(r => r.Data.Offset == 2).Id && f.Writes == 0);   // decidir no escribe
            });
            Test("máximo: EXPO puesto → MCR se propone; ya todo puesto → nada que cambiar", () =>
            {
                var (s, f, _) = Start(Fixture(Q(4, 3, Mcr, form: "Overclocking")));
                f.Bytes[0] = f.Bytes[1] = f.Bytes[2] = 1;
                var m = BiosMax.For([RamWin("ok"), BarWin("ok")], s.Get(), "MSI", true, false);
                Check(m.Where(i => i.Id != "mcr").All(i => i.State == "ok" && i.Change is null) && One(m, "mcr") is { State: "todo", Change.Value: 1 });
                f.Bytes[3] = 1;
                Check(BiosMax.For([RamWin("ok"), BarWin("ok")], s.Get(), "MSI", true, false).All(i => i.State == "ok" && i.Change is null));
            });
            Test("máximo: placa que no deja escribir → sin cambios y con la ruta para hacerlo a mano", () =>
            {
                var (_, _, v) = Start();
                var m = BiosMax.For([RamWin("info"), BarWin("warn")], v with { Writable = false }, "MSI", true, true);
                Check(m.Where(i => i.State == "todo").All(i => i.Change is null && i.Where is { } w && w.StartsWith("Supr al encender, F7, ") && w.EndsWith("Guarda con F10.")));
                Check(One(m, "ram").Where!.Contains("«EXPO»: Profile 1"));
            });
            Test("máximo: sin catálogo manda Windows; nunca propone overclock", () =>
            {
                var m = BiosMax.For([RamWin("info"), BarWin("warn")], null, "ASUSTeK COMPUTER INC.", true, true);
                Check(m.All(i => i.Change is null) && One(m, "ram") is { State: "unknown", Where: { } w } && w.Contains("EXPO") && One(m, "rebar").State == "todo");
                Check(BiosMax.For([RamWin("info")], null, "MSI", true, false) is var n && One(n, "ram").Where is null);   // sin módulos lentos, no inventa
                var ok = BiosMax.For([RamWin("ok"), BarWin("ok")], null, "MSI", true, false);
                Check(One(ok, "rebar").State == "ok" && One(ok, "above4g").State == "ok" && One(ok, "mcr") is { State: "unknown", Change: null });
                Check(BiosMax.For([RamWin("ok"), BarWin("ok", "Tu RTX 2060 no lo admite.")], null, "MSI", true, false).All(i => i.Id != "above4g"));
                Check(BiosMax.For([RamWin("ok"), BarWin("info", Rig.NoDgpu + ": no aplica.")], null, "MSI", false, false).Select(i => i.Id).SequenceEqual(["ram"]));
                Check(!BiosMax.Names.Any(n => new[] { "PBO", "Curve", "Voltage", "Ratio", "Frequency", "FCLK", "Boost" }.Any(x => n.Contains(x, StringComparison.OrdinalIgnoreCase))));
            });
            Test("máximo: otras placas → ruta de Memory Context Restore de cada marca y opcionales solo con el perfil puesto", () =>
            {
                BiosMaxItem[] Ok(string maker, bool amd = true) => BiosMax.For([RamWin("ok"), BarWin("ok")], null, maker, amd, false);
                Check(One(Ok("ASUSTeK COMPUTER INC."), "mcr").Where!.Contains("DRAM Timing Control") && One(Ok("Gigabyte Technology Co., Ltd."), "mcr").Where!.Contains("Advanced Memory Settings")
                      && One(Ok("ASRock"), "mcr").Where!.StartsWith("F2 al encender, Advanced → AMD CBS") && One(Ok("MSI"), "mcr").Where!.Contains("OC → «Memory Context Restore»")
                      && One(Ok("Dell Inc."), "mcr").Where!.StartsWith("Búscalo"));
                var msi = Ok("MSI").Where(i => i.State == "opt").ToArray();
                Check(msi.Select(i => i.Id).SequenceEqual(["latency", "ramtune"]) && msi.All(i => i.Change is null && i.Where!.EndsWith("Guarda con F10.")));
                Check(One(Ok("Gigabyte Technology Co., Ltd."), "ramtune").Where!.Contains("Low Latency Support") && One(Ok("ASUSTeK COMPUTER INC."), "ramtune").Title == "EXPO Tweaked"
                      && Ok("ASRock").All(i => i.State != "opt") && Ok("MSI", amd: false).All(i => i.State != "opt"));
                // sin el perfil de la RAM puesto no se ofrece apretar nada
                Check(BiosMax.For([RamWin("info"), BarWin("ok")], null, "MSI", true, true).All(i => i.State != "opt"));
                // con catálogo: solo los que esa BIOS trae, y nunca con botón aunque la placa deje escribir
                var (s, f, _) = Start(Fixture(Q(4, 3, Mcr, form: "Overclocking"), Q(5, 3, "Latency Killer", form: "Overclocking")));
                f.Bytes[0] = f.Bytes[1] = f.Bytes[2] = f.Bytes[3] = 1;
                var cat = BiosMax.For([RamWin("ok"), BarWin("ok")], s.Get(), "MSI", true, false);
                Check(cat.Where(i => i.State == "opt").Select(i => i.Id).SequenceEqual(["latency"]) && cat.All(i => i.Change is null));
                Check(BiosMax.Extras("msi").Concat(BiosMax.Extras("gigabyte")).Concat(BiosMax.Extras("asus")).All(e => e.Item is { State: "opt", Change: null, Detail.Length: > 40 }));
            });
        }
        finally { if (Directory.Exists(root)) Directory.Delete(root, true); }
        return string.Join(Environment.NewLine, log);
        static EmbeddedCatalog FixtureFor(BiosSetup service) => service.embedded;
    }
}
