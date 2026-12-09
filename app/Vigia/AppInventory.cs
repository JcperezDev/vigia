using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Xml;
using Microsoft.Win32;
using Windows.ApplicationModel;
using Windows.Foundation;
using Windows.Management.Deployment;

namespace Vigia;

/// <summary>Un paquete AppX/MSIX tal como lo ve Windows. Me: instalado en tu usuario. Others: cuántos otros usuarios lo tienen
/// (solo el número: los nombres no salen de aquí). Provisioned: Windows lo instala a cada usuario nuevo.</summary>
public sealed record AppPkg(
    string Name, string FullName, string Family, string Version, string Arch, string Publisher, string Signature,
    bool Framework, bool NonRemovable, bool Resource, bool Bundle, string Status, string? Location, string[] Deps,
    bool Me, int Others, bool Provisioned, string? ProvName, string? Display = null, string? PublisherName = null);

/// <summary>Un programa clásico de los registrados en «Desinstalar programas». Key: clave del registro (sin ruta personal).</summary>
public sealed record Win32App(
    string Key, string Name, string? Publisher, string? Version, string Scope, string Arch, string? MsiCode, bool HasUninstaller,
    string? Location, long SizeKb, string? Uninstall = null, string? Installed = null, string? Icon = null);

/// <summary>Lo que se leyó. Ok = false es un fallo de lectura, que no es lo mismo que «no hay apps».</summary>
public sealed record AppInventoryData(
    bool Ok, string? Error, bool AllUsers, bool ProvisionedOk, List<AppPkg> Packages, List<Win32App> Win32,
    List<string> Warnings, DateTime At, bool StoreBlocked, bool Managed);

/// <summary>Todo lo que toca Windows pasa por aquí, para poder probar el resto con un falso (sin quitar nada real).</summary>
public interface IAppHost
{
    AppInventoryData Scan(CancellationToken ct);
    /// <summary>Quita el paquete de tu usuario. state: removed, gone (ya no estaba), protected, failed, timeout, cancelled.</summary>
    (string State, string? Error) RemoveForUser(string fullName, CancellationToken ct);
    (string State, string? Error) Deprovision(string provName, CancellationToken ct);
    (string State, string? Error) Register(string manifest, CancellationToken ct);
    /// <summary>Procesos abiertos cuyo ejecutable está dentro de esa carpeta (solo nombres). No cierra nada.</summary>
    List<string> RunningUnder(string? folder);
    bool FileExists(string path);
    bool Win32Present(string key);
}

/// <summary>Lectura real de Windows con su gestor de paquetes (Windows.Management.Deployment), sin PowerShell ni otros
/// programas. Solo lee, salvo las tres operaciones de quitar/desaprovisionar/registrar, que reciben un nombre ya validado.</summary>
public sealed partial class WindowsAppHost : IAppHost
{
    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._~\-]{2,250}$")] internal static partial Regex PkgRx();

    // La misma comprobación que usa Windows para su columna «NonRemovable» (lista de apps que no deja quitar).
    [DllImport("appxalluserstore.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int IsPackageFamilyInUninstallBlocklist(string family, [MarshalAs(UnmanagedType.Bool)] out bool blocked);

    internal static bool NonRemovable(Package p)
    {
        if (p.SignatureKind == PackageSignatureKind.System) return true;
        try { return IsPackageFamilyInUninstallBlocklist(p.Id.FamilyName, out var b) == 0 && b; } catch { return false; }
    }

    internal static string StatusOf(Package p)
    {
        try
        {
            var s = p.Status;
            if (s.VerifyIsOK()) return "Ok";
            var bad = new List<string>();
            if (s.Tampered) bad.Add("Tampered"); if (s.Disabled) bad.Add("Disabled"); if (s.NotAvailable) bad.Add("NotAvailable");
            if (s.LicenseIssue) bad.Add("LicenseIssue"); if (s.Modified) bad.Add("Modified"); if (s.NeedsRemediation) bad.Add("NeedsRemediation");
            if (s.Servicing) bad.Add("Servicing"); if (s.DeploymentInProgress) bad.Add("DeploymentInProgress"); if (s.DependencyIssue) bad.Add("DependencyIssue");
            if (s.DataOffline) bad.Add("DataOffline"); if (s.PackageOffline) bad.Add("PackageOffline");
            return bad.Count > 0 ? string.Join(", ", bad) : "Ok";
        }
        catch { return ""; }
    }

    static string? Safe(Func<string?> f) { try { return f(); } catch { return null; } }
    static string Ver(PackageVersion v) => $"{v.Major}.{v.Minor}.{v.Build}.{v.Revision}";

    /// <summary>Familia «Nombre_IdEditor» a partir del nombre completo «Nombre_Versión_Arq_Recurso_IdEditor».</summary>
    internal static string? FamilyOf(string full)
    {
        var parts = full.Split('_');
        return parts.Length == 5 && parts[0].Length > 0 && parts[4].Length > 0 ? parts[0] + "_" + parts[4] : null;
    }

    /// <summary>La lista con la misma forma que lee AppParse.Packages: todos los usuarios si se puede, si no el tuyo, más las aprovisionadas.</summary>
    internal static JsonObject ScanRaw(CancellationToken ct)
    {
        var pm = new PackageManager();
        var me = System.Security.Principal.WindowsIdentity.GetCurrent().User?.Value ?? "";
        var errors = new JsonArray(); bool all = false, provOk = false;
        List<Package> pk;
        try { pk = pm.FindPackages().ToList(); all = true; }
        catch (Exception ex) { errors.Add("allusers: " + ex.Message); pk = pm.FindPackagesForUser("").ToList(); }
        var list = new JsonArray();
        foreach (var p in pk)
        {
            ct.ThrowIfCancellationRequested();
            var id = p.Id;
            bool mine = !all; int others = 0;
            if (all)
                try
                {
                    foreach (var u in pm.FindUsers(id.FullName))
                    {
                        if (u.InstallState != PackageInstallState.Installed) continue;
                        if (string.Equals(u.UserSecurityId, me, StringComparison.OrdinalIgnoreCase)) mine = true; else others++;
                    }
                }
                catch { }
            var deps = new JsonArray();
            try { foreach (var d in p.Dependencies) deps.Add(d.Id.Name); } catch { }
            list.Add(new JsonObject
            {
                ["name"] = id.Name, ["full"] = id.FullName, ["family"] = id.FamilyName, ["ver"] = Ver(id.Version),
                ["arch"] = id.Architecture.ToString(), ["pub"] = id.Publisher, ["sig"] = Safe(() => p.SignatureKind.ToString()) ?? "",
                ["fw"] = p.IsFramework, ["nr"] = NonRemovable(p), ["res"] = p.IsResourcePackage, ["bundle"] = p.IsBundle,
                ["status"] = StatusOf(p), ["loc"] = Safe(() => p.InstalledPath) ?? "", ["deps"] = deps, ["me"] = mine, ["others"] = others,
            });
        }
        var prov = new JsonArray();
        try
        {
            foreach (var p in pm.FindProvisionedPackages()) prov.Add(new JsonObject { ["name"] = p.Id.Name, ["pkg"] = p.Id.FullName, ["ver"] = Ver(p.Id.Version) });
            provOk = true;
        }
        catch (Exception ex) { errors.Add("provisioned: " + ex.Message); prov = []; }
        return new JsonObject { ["allUsers"] = all, ["provOk"] = provOk, ["errors"] = errors, ["packages"] = list, ["provisioned"] = prov };
    }

    public AppInventoryData Scan(CancellationToken ct)
    {
        var warnings = new List<string>();
        List<AppPkg> pkgs = [];
        bool ok = false, all = false, prov = false; string? error = null;
        // la lectura va aparte con tiempo máximo: si Windows se queda colgado, Vigia no se queda esperando
        using var lim = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var t = Task.Run(() => ScanRaw(lim.Token));
        try
        {
            if (!t.Wait(TimeSpan.FromSeconds(90), ct)) { lim.Cancel(); error = "Windows tardó más de 90 s en dar la lista de apps."; }
            else
            {
                (pkgs, all, prov) = AppParse.Packages(t.Result, warnings);
                ok = true;
                foreach (var p in pkgs.ToList()) if (p.Location is { Length: > 0 })
                {
                    var (d, pn) = AppManifest.Names(p.Location, p.Name, p.FullName);
                    if (d is not null || pn is not null) pkgs[pkgs.IndexOf(p)] = p with { Display = d, PublisherName = pn };
                }
            }
        }
        catch (OperationCanceledException) { lim.Cancel(); error = "Cancelado."; }
        catch (AggregateException ex) when (ex.InnerException is OperationCanceledException) { error = "Cancelado."; }
        catch (Exception ex) { error = "No pude leer la lista de apps de Windows. " + (ex.InnerException ?? ex).Message; }
        List<Win32App> w32 = [];
        try { w32 = Win32Reader.Read(); } catch (Exception ex) { warnings.Add("Programas clásicos: " + ex.Message); }
        return new(ok, error, all, prov, pkgs, w32, warnings, DateTime.Now, Policies.StoreBlocked(), Policies.Managed());
    }

    /// <summary>Espera una operación del gestor de paquetes con tiempo máximo. Cancelar o pasarse del tiempo la cancela en Windows.</summary>
    internal static (string State, string? Error) Await(IAsyncOperationWithProgress<DeploymentResult, DeploymentProgress> op, CancellationToken ct, int seconds)
    {
        using var lim = CancellationTokenSource.CreateLinkedTokenSource(ct);
        lim.CancelAfter(TimeSpan.FromSeconds(seconds));
        try
        {
            var r = WindowsRuntimeSystemExtensions.AsTask(op, lim.Token).GetAwaiter().GetResult();
            var hr = r.ExtendedErrorCode?.HResult ?? 0;
            return hr == 0 ? ("ok", null) : ("failed", $"{r.ErrorText} (0x{hr:X8})".Trim());
        }
        catch (OperationCanceledException) { return ct.IsCancellationRequested ? ("cancelled", null) : ("timeout", $"tardó más de {seconds} s"); }
        catch (Exception ex) { return ("failed", $"{ex.Message} (0x{ex.HResult:X8})"); }
    }

    // Quita solo de tu usuario el paquete exacto. Antes vuelve a comprobar que no es framework, ni no removible, ni del sistema.
    public (string State, string? Error) RemoveForUser(string fullName, CancellationToken ct)
    {
        if (!PkgRx().IsMatch(fullName)) return ("failed", "Nombre de paquete no válido.");
        try
        {
            var pm = new PackageManager();
            var p = pm.FindPackageForUser("", fullName);
            if (p is null) return ("gone", null);
            if (p.IsFramework || NonRemovable(p) || p.SignatureKind == PackageSignatureKind.System) return ("protected", null);
            var (st, err) = Await(pm.RemovePackageAsync(fullName), ct, 180);
            if (st != "ok") return (st, err);
            return pm.FindPackageForUser("", fullName) is null ? ("removed", null) : ("failed", "Windows dice que la quitó, pero sigue instalada.");
        }
        catch (Exception ex) { return ("failed", $"{ex.Message} (0x{ex.HResult:X8})"); }
    }

    // Deja de instalarla a los usuarios nuevos (todo el equipo: necesita administrador).
    public (string State, string? Error) Deprovision(string provName, CancellationToken ct)
    {
        if (!PkgRx().IsMatch(provName) || FamilyOf(provName) is not { } fam) return ("failed", "Nombre de paquete no válido.");
        try
        {
            var pm = new PackageManager();
            bool Still() => pm.FindProvisionedPackages().Any(x => string.Equals(x.Id.FamilyName, fam, StringComparison.OrdinalIgnoreCase));
            if (!Still()) return ("gone", null);
            var (st, err) = Await(pm.DeprovisionPackageForAllUsersAsync(fam), ct, 300);
            if (st != "ok") return (st, err);
            return Still() ? ("failed", "Sigue aprovisionada.") : ("removed", null);
        }
        catch (Exception ex) { return ("failed", $"{ex.Message} (0x{ex.HResult:X8})"); }
    }

    public (string State, string? Error) Register(string manifest, CancellationToken ct)
    {
        if (!AppRecovery.SafeManifest(manifest)) return ("failed", "Esa ruta no es la de un paquete de Windows.");
        try
        {
            var (st, err) = Await(new PackageManager().RegisterPackageAsync(new Uri(manifest), null, DeploymentOptions.None), ct, 300);
            return st == "ok" ? ("registered", null) : (st, err);
        }
        catch (Exception ex) { return ("failed", $"{ex.Message} (0x{ex.HResult:X8})"); }
    }

    /// <summary>Copias de seguridad: vuelve a poner en tu usuario una app de Windows quitada solo de tu usuario. ready: ya estaba;
    /// registered: vuelta a poner; gone: el paquete ya no está en Windows (hay que bajarla de la Store).</summary>
    internal static (string State, string? Error) ReRegister(string name, CancellationToken ct)
    {
        if (!PkgRx().IsMatch(name) || name.Contains('_')) return ("failed", "Nombre de paquete no válido.");
        try
        {
            var pm = new PackageManager();
            if (pm.FindPackagesForUser("").Any(p => string.Equals(p.Id.Name, name, StringComparison.OrdinalIgnoreCase))) return ("ready", null);
            var src = pm.FindPackages().FirstOrDefault(p => string.Equals(p.Id.Name, name, StringComparison.OrdinalIgnoreCase));
            if (src is null || Safe(() => src.InstalledPath) is not { Length: > 0 } loc) return ("gone", null);
            var (st, err) = Await(pm.RegisterPackageAsync(new Uri(Path.Combine(loc, "AppxManifest.xml")), null, DeploymentOptions.None), ct, 300);
            return st == "ok" ? ("registered", null) : (st, err);
        }
        catch (Exception ex) { return ("failed", $"{ex.Message} (0x{ex.HResult:X8})"); }
    }

    public List<string> RunningUnder(string? folder)
    {
        var res = new List<string>();
        if (string.IsNullOrEmpty(folder)) return res;
        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(folder)) + Path.DirectorySeparatorChar;
        foreach (var p in Process.GetProcesses())
        {
            try
            {
                var path = ImagePath(p);
                if (path is not null && path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) res.Add(p.ProcessName);
            }
            catch { }
            finally { p.Dispose(); }
        }
        return res.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll", EntryPoint = "QueryFullProcessImageNameW", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool QueryFullProcessImageName(IntPtr h, uint flags, [Out] char[] buf, ref int size);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

    /// <summary>Ruta del ejecutable con el permiso mínimo (consultar, no leer memoria): no abre ni toca el proceso.</summary>
    static string? ImagePath(Process p)
    {
        var h = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, p.Id);
        if (h == IntPtr.Zero) return null;
        try { var buf = new char[1024]; var n = buf.Length; return QueryFullProcessImageName(h, 0, buf, ref n) ? new string(buf, 0, n) : null; }
        finally { CloseHandle(h); }
    }

    public bool FileExists(string path) => File.Exists(path);
    public bool Win32Present(string key) => Win32Reader.Read().Any(w => w.Key == key);
}

/// <summary>Convierte la lectura del gestor de paquetes en registros. Nunca lanza: lo que falta queda vacío, lo raro se salta.</summary>
public static class AppParse
{
    public static string? Str(JsonObject? o, string k)
    {
        try { return o?[k] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null; } catch { return null; }
    }
    static bool Bool(JsonObject o, string k) { try { return o[k] is JsonValue v && v.TryGetValue<bool>(out var b) && b; } catch { return false; } }
    static int Int(JsonObject o, string k) { try { return o[k] is JsonValue v && v.TryGetValue<int>(out var i) ? i : 0; } catch { return 0; } }
    static IEnumerable<JsonObject> Objs(JsonNode? n) => n is JsonArray a ? a.OfType<JsonObject>() : n is JsonObject o ? [o] : [];
    static string[] Strs(JsonNode? n) => n is JsonArray a ? a.Select(x => { try { return x is JsonValue v && v.TryGetValue<string>(out var s) ? s : null; } catch { return null; } }).OfType<string>().Where(s => s.Length > 0).ToArray()
        : n is JsonValue v1 && v1.TryGetValue<string>(out var one) && one.Length > 0 ? [one] : [];

    public static (List<AppPkg> Pkgs, bool AllUsers, bool ProvOk) Packages(JsonObject o, List<string> warnings)
    {
        var all = Bool(o, "allUsers"); var provOk = Bool(o, "provOk");
        foreach (var e in Strs(o["errors"])) warnings.Add(e);
        var prov = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in Objs(o["provisioned"]))
            if (Str(p, "name") is { Length: > 0 } n && Str(p, "pkg") is { Length: > 0 } pk && WindowsAppHost.PkgRx().IsMatch(n)) prov[n] = pk;
        var byFull = new Dictionary<string, AppPkg>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in Objs(o["packages"]))
        {
            var name = Str(p, "name"); var full = Str(p, "full");
            if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(full) || !WindowsAppHost.PkgRx().IsMatch(full) || !WindowsAppHost.PkgRx().IsMatch(name)) continue;   // sin identidad válida: no se lista
            var me = Bool(p, "me"); var others = Int(p, "others");
            if (byFull.TryGetValue(full, out var dup)) { byFull[full] = dup with { Me = dup.Me || me, Others = Math.Max(dup.Others, others) }; continue; }
            byFull[full] = new AppPkg(name, full, Str(p, "family") ?? "", Str(p, "ver") ?? "", Str(p, "arch") ?? "", Str(p, "pub") ?? "",
                Str(p, "sig") ?? "", Bool(p, "fw"), Bool(p, "nr"), Bool(p, "res"), Bool(p, "bundle"), Str(p, "status") ?? "",
                Str(p, "loc") is { Length: > 0 } l ? l : null, Strs(p["deps"]), me, others, prov.ContainsKey(name), prov.GetValueOrDefault(name));
        }
        var list = byFull.Values.ToList();
        // aprovisionadas que nadie tiene instaladas todavía: también salen (solo se pueden desaprovisionar)
        foreach (var (n, pk) in prov)
            if (!list.Any(x => x.Name.Equals(n, StringComparison.OrdinalIgnoreCase)) && WindowsAppHost.PkgRx().IsMatch(pk))
                list.Add(new AppPkg(n, pk, "", pk.Split('_').ElementAtOrDefault(1) ?? "", "", "", "Store", false, false, false, false, "Ok", null, [], false, 0, true, pk));
        return (list, all, provOk);
    }
}

/// <summary>Nombre visible y editor desde el AppxManifest.xml del paquete (los «ms-resource:» se resuelven con Windows).</summary>
static class AppManifest
{
    [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)]
    static extern int SHLoadIndirectString(string src, StringBuilder buf, int cap, IntPtr reserved);

    public static (string? Display, string? Publisher) Names(string folder, string name, string full)
    {
        try
        {
            var f = Path.Combine(folder, "AppxManifest.xml");
            if (!File.Exists(f)) return (null, null);
            var x = new XmlDocument { XmlResolver = null };
            using (var r = XmlReader.Create(f, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 4_000_000 })) x.Load(r);
            var ns = new XmlNamespaceManager(x.NameTable); ns.AddNamespace("m", x.DocumentElement!.NamespaceURI);
            string? Read(string xp) => x.SelectSingleNode(xp, ns)?.InnerText?.Trim();
            return (Resolve(Read("/m:Package/m:Properties/m:DisplayName"), name, full), Resolve(Read("/m:Package/m:Properties/m:PublisherDisplayName"), name, full));
        }
        catch { return (null, null); }
    }

    static string? Resolve(string? s, string name, string full)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        if (!s.StartsWith("ms-resource:", StringComparison.OrdinalIgnoreCase)) return s.Length > 120 ? s[..120] : s;
        var rest = s["ms-resource:".Length..];
        var uri = rest.StartsWith("//") ? "ms-resource:" + rest : rest.StartsWith('/') ? $"ms-resource://{name}{rest}" : $"ms-resource://{name}/Resources/{rest}";
        var sb = new StringBuilder(512);
        if (SHLoadIndirectString($"@{{{full}?{uri}}}", sb, sb.Capacity, IntPtr.Zero) == 0 && sb.Length > 0) return sb.ToString();
        sb.Clear();
        return SHLoadIndirectString($"@{{{full}?ms-resource://{name}/{rest}}}", sb, sb.Capacity, IntPtr.Zero) == 0 && sb.Length > 0 ? sb.ToString() : null;
    }
}

/// <summary>Programas clásicos: claves Uninstall de HKLM (64 y 32 bits) y HKCU. Solo lee; nunca ejecuta UninstallString.</summary>
public static partial class Win32Reader
{
    [GeneratedRegex(@"^\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}$")] internal static partial Regex GuidRx();
    internal const string Sub = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";

    public static List<Win32App> Read()
    {
        var res = new List<Win32App>();
        void From(RegistryHive hive, RegistryView view, string scope, string arch)
        {
            using var b = RegistryKey.OpenBaseKey(hive, view);
            using var u = b.OpenSubKey(Sub);
            if (u is null) return;
            foreach (var k in u.GetSubKeyNames())
            {
                try
                {
                    using var e = u.OpenSubKey(k);
                    if (e is null) continue;
                    var row = Entry(k, scope, arch, n => e.GetValue(n));
                    if (row is not null) res.Add(row);
                }
                catch { }
            }
        }
        From(RegistryHive.LocalMachine, RegistryView.Registry64, "machine", "x64");
        if (Environment.Is64BitOperatingSystem) From(RegistryHive.LocalMachine, RegistryView.Registry32, "machine", "x86");
        From(RegistryHive.CurrentUser, RegistryView.Default, "user", "");
        // el mismo programa puede salir en dos vistas: uno por nombre + versión + ámbito
        return res.GroupBy(w => (w.Name.ToLowerInvariant(), w.Version, w.Scope)).Select(g => g.First()).OrderBy(w => w.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
    }

    /// <summary>Una entrada del registro como programa visible, o null si es una actualización, un componente oculto o no tiene nombre.</summary>
    internal static Win32App? Entry(string keyName, string scope, string arch, Func<string, object?> get)
    {
        string? S(string n) => get(n) is string s && s.Trim().Length > 0 ? s.Trim() : null;
        var name = S("DisplayName");
        if (name is null) return null;
        if (get("SystemComponent") is int sc && sc == 1) return null;
        if (S("ParentKeyName") is not null) return null;
        if (S("ReleaseType") is { } rt && Regex.IsMatch(rt, "Update|Hotfix|Security", RegexOptions.IgnoreCase)) return null;
        var msi = get("WindowsInstaller") is int wi && wi == 1 && GuidRx().IsMatch(keyName) ? keyName.ToUpperInvariant() : null;
        long size = get("EstimatedSize") is int es ? es : 0;
        var key = $"{scope}:{arch}:{keyName}";
        return new Win32App(key, name.Length > 160 ? name[..160] : name, S("Publisher"), S("DisplayVersion"), scope, arch, msi,
            S("UninstallString") is not null || msi is not null, S("InstallLocation"), size, S("UninstallString"), InstallDate(S("InstallDate")), S("DisplayIcon"));
    }

    /// <summary>InstallDate del registro (AAAAMMDD) como fecha ISO; null si no está o tiene otra forma.</summary>
    internal static string? InstallDate(string? s) =>
        s is { Length: 8 } && DateTime.TryParseExact(s, "yyyyMMdd", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out var d)
            && d.Year >= 1995 && d <= DateTime.Now.AddDays(1) ? d.ToString("yyyy-MM-dd") : null;
}

/// <summary>Políticas de empresa que cambian lo que se puede hacer. Solo se leen; Vigia no las salta.</summary>
static class Policies
{
    static object? Val(string path, string name)
    {
        try { using var k = Registry.LocalMachine.OpenSubKey(path); return k?.GetValue(name); } catch { return null; }
    }
    public static bool StoreBlocked() =>
        Val(@"SOFTWARE\Policies\Microsoft\WindowsStore", "RemoveWindowsStore") is int a && a == 1
        || Val(@"SOFTWARE\Policies\Microsoft\WindowsStore", "DisableStoreApps") is int b && b == 1;
    /// <summary>¿Lo administra una organización? (unido a un dominio o con la política de quitar apps de Microsoft activa)</summary>
    [DllImport("netapi32.dll", CharSet = CharSet.Unicode)] static extern int NetGetJoinInformation(string? server, out IntPtr name, out int status);
    [DllImport("netapi32.dll")] static extern int NetApiBufferFree(IntPtr buf);

    public static bool Managed()
    {
        try
        {
            // 3 = NetSetupDomainName: unido a un dominio. No consulta la red.
            if (NetGetJoinInformation(null, out var buf, out var st) == 0) { NetApiBufferFree(buf); if (st == 3) return true; }
        }
        catch { }
        return Val(@"SOFTWARE\Policies\Microsoft\Windows\Appx\RemoveDefaultMicrosoftStorePackages", "Enabled") is int e && e == 1;
    }
}
