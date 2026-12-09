using System.ComponentModel;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Win32;
using VigiaStartup;

namespace Puente;

/// <summary>
/// Instalar, actualizar, migrar, reparar, volver atrás y quitar Vigia en %ProgramFiles%\Vigia.
///
/// Cómo se evita que algo a medias rompa Vigia:
///  - cada versión va en su carpeta (versiones\x.y.z); nunca se escribe encima de archivos que puedan estar abiertos;
///  - lo bajado se guarda en la carpeta protegida (.descargas) y se comprueba ahí: manifiesto firmado (versión, tamaño,
///    SHA-256 de cada pieza) + la firma de cada archivo. Ningún usuario sin permisos puede cambiarlo después;
///  - la versión nueva se prepara aparte (x.y.z.preparando), se le ponen los permisos, se comprueba que arranca
///    (como tu usuario, sin permisos) y solo entonces se cambia estado.json, que es un único archivo que se escribe
///    de una vez: o queda la versión vieja o la nueva, nunca una mezcla;
///  - diario.json dice en qué paso se iba: si se va la luz, la próxima vez se termina o se deshace;
///  - la versión anterior se queda para volver a ella; lo más viejo se borra cuando nadie lo tiene abierto.
/// </summary>
static partial class Program
{
    /// <summary>Piso de compatibilidad: la primera Vigia con controles del inicio elevado protegido.</summary>
    internal static readonly Version MinVigia = new(0, 21, 12); // previous code cannot manage the new protected startup task
    const string ManifestName = "vigia-manifest.json";
    const long MaxManifest = 64 * 1024, MaxPuente = 256L << 20, MaxPackage = 1L << 30;

    static bool Yes => _args.Contains("--yes");
    /// <summary>Con --uninstall: quita también los datos (ajustes, copias, historial, registros). Lo pide «Desinstalar» de Vigia.</summary>
    static bool Purge => _args.Contains("--purge");

    internal static void AtomicWrite(string path, string text)
    {
        var tmp = path + ".tmp";
        using (var fs = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            fs.Write(Encoding.UTF8.GetBytes(text));
            fs.Flush(flushToDisk: true);   // que esté en el disco antes de ponerlo en su sitio
        }
        File.Move(tmp, path, overwrite: true);
    }

    // ---------------------------------------------------------------- manifiesto firmado

    internal sealed record PkgFile(string Name, long Size, string Sha256);
    internal sealed record Manifest(Version Version, Version? MinVersion, PkgFile Package, PkgFile? Puente, Version? PuenteVersion);

    static readonly Regex HexRx = new("^[0-9a-fA-F]{64}$", RegexOptions.CultureInvariant);

    /// <summary>
    /// Comprueba la firma del manifiesto (sobre sus bytes exactos) y después cada campo. Un manifiesto firmado pero de
    /// otro producto, con nombres raros o sin huellas no vale.
    /// </summary>
    internal static Manifest ParseManifest(byte[] bytes, string sigB64)
    {
        if (bytes.Length is 0 or > (int)MaxManifest) throw new InvalidOperationException("el manifiesto de la versión no es válido.");
        if (!VerifyBytes(bytes, sigB64)) throw new InvalidOperationException("la firma del manifiesto no coincide. No viene de la publicación de Vigia; no se instaló nada.");
        if (JsonNode.Parse(bytes) is not JsonObject o || (int?)o["schema"] != 1 || (string?)o["product"] != "Vigia")
            throw new InvalidOperationException("el manifiesto de la versión no es de Vigia.");
        static Version Ver(JsonNode? n, string what) => n?.GetValueKind() == System.Text.Json.JsonValueKind.String
            && Version.TryParse((string?)n, out var v) && v.Revision <= 0 ? Norm(v)
            : throw new InvalidOperationException($"el manifiesto no trae {what}.");
        var ver = Ver(o["version"], "la versión");
        Version? min = o["minVersion"] is null ? null : Ver(o["minVersion"], "la versión mínima");
        PkgFile Piece(JsonNode? n, string expected)
        {
            long size = 0; string? h = null;
            var ok = n is JsonObject f && (string?)f["name"] == expected
                && f["size"]?.GetValueKind() == System.Text.Json.JsonValueKind.Number && (size = (long)f["size"]!) is > 0 and <= MaxPackage
                && (h = f["sha256"]?.GetValueKind() == System.Text.Json.JsonValueKind.String ? (string?)f["sha256"] : null) is not null && HexRx.IsMatch(h);
            if (!ok) throw new InvalidOperationException($"el manifiesto no describe bien {expected}.");
            return new PkgFile(expected, size, h!.ToUpperInvariant());
        }
        var pkg = Piece(o["package"], $"Vigia-{ver.ToString(3)}-win-x64.zip");
        PkgFile? pu = o["puente"] is JsonObject ? Piece(o["puente"], "Puente.exe") : null;
        Version? puv = pu is null ? null : Ver(o["puente"]!["version"], "la versión de Puente");
        if (min is not null && min > ver) throw new InvalidOperationException("el manifiesto pide una versión mínima mayor que la suya.");
        return new Manifest(ver, min, pkg, pu, puv);
    }

    /// <summary>Para publicar: escribe el manifiesto de una carpeta con el zip y Puente.exe (lo firma luego --sign).</summary>
    static int MakeManifest(string dir, string version, string? minVersion)
    {
        var v = Norm(Version.Parse(version));
        JsonObject F(string name, Version? fileVer = null)
        {
            var p = Path.Combine(dir, name);
            var o = new JsonObject { ["name"] = name, ["size"] = new FileInfo(p).Length, ["sha256"] = Sha256(p) };
            if (fileVer is not null) o["version"] = fileVer.ToString(3);
            return o;
        }
        var m = new JsonObject
        {
            ["schema"] = 1, ["product"] = "Vigia", ["version"] = v.ToString(3),
            ["package"] = F($"Vigia-{v.ToString(3)}-win-x64.zip"),
        };
        if (minVersion is { Length: > 0 })
        {
            var min = Norm(Version.Parse(minVersion));
            if (min > v) { Console.Error.WriteLine($"La versión mínima {min.ToString(3)} no puede ser más nueva que {v.ToString(3)}."); return 1; }
            m["minVersion"] = min.ToString(3);
        }
        var pu = Path.Combine(dir, "Puente.exe");
        if (File.Exists(pu)) m["puente"] = F("Puente.exe", FileVersion(pu));
        File.WriteAllText(Path.Combine(dir, ManifestName), m.ToJsonString(new() { WriteIndented = true }));
        Console.WriteLine(Path.Combine(dir, ManifestName));
        return 0;
    }

    /// <summary>Para publicar: comprueba un manifiesto firmado y que cada pieza de su carpeta coincide.</summary>
    static int VerifyManifest(string file)
    {
        var dir = Path.GetDirectoryName(Path.GetFullPath(file))!;
        try
        {
            var m = ParseManifest(File.ReadAllBytes(file), File.ReadAllText(file + ".sig"));
            int bad = 0;
            foreach (var f in new[] { m.Package, m.Puente }.OfType<PkgFile>())
            {
                var p = Path.Combine(dir, f.Name);
                var ok = File.Exists(p) && new FileInfo(p).Length == f.Size && Sha256(p) == f.Sha256 && File.Exists(p + ".sig") && Verify(p, File.ReadAllText(p + ".sig"));
                if (!ok) bad++;
                Console.WriteLine($"{(ok ? "OK  " : "FAIL")} {f.Name} {f.Size}");
            }
            Console.WriteLine($"manifiesto {m.Version} (mínima {m.MinVersion?.ToString(3) ?? "-"}, Puente {m.PuenteVersion?.ToString(3) ?? "-"}): {(bad == 0 ? "bien" : bad + " fallos")}");
            return bad == 0 ? 0 : 1;
        }
        catch (Exception e) { Console.WriteLine("FAIL " + e.Message); return 1; }
    }

    static int PrintState()
    {
        var st = State.Load();
        var cur = st.Current is { } c ? Layout.VersionDir(c) : null;
        Console.WriteLine(new JsonObject
        {
            ["root"] = Layout.Root, ["current"] = st.Current?.ToString(3), ["previous"] = st.Previous?.ToString(3),
            ["highest"] = st.Highest?.ToString(3), ["floor"] = st.Floor?.ToString(3), ["legacy"] = st.Legacy,
            ["journal"] = Journal.Read()?.Phase,
            ["filesOk"] = cur is not null && FilesProblem(cur) is null,
            ["aclProblem"] = Directory.Exists(Layout.Root) ? Acl.Problem(Layout.Root) : "no existe",
            ["legacyFound"] = LegacyVersion()?.ToString(3),
        }.ToJsonString());
        return 0;
    }

    /// <summary>Prueba los permisos en una carpeta temporal: protegida, con un permiso suelto, con un enlace. No toca la instalación.
    /// Necesita administrador (pone de dueño a Administradores, como al instalar): sin permisos sale con 2 y lo dice.</summary>
    static int AclTest()
    {
        int fails = 0;
        void Case(bool ok, string what) { if (!ok) fails++; Console.WriteLine($"{(ok ? "OK  " : "FAIL")} {what}"); }

        // Lo que ve el usuario cuando los permisos no cuadran: nunca la etiqueta interna, y traducido en todos los idiomas.
        foreach (var (why, debe) in new (string, string)[]
        {
            (@"unsafe-ancestor-acl C:\Program Files | allow BUILTIN\Usuarios", @"BUILTIN\Usuarios"),
            (@"unsafe-ancestor-acl C:\ | owner PC\juanca", @"PC\juanca"),
            (@"unsafe-ancestor-acl C:\Program Files | no-acl", "Program Files"),
            (@"unsafe-root-acl C:\Program Files\Vigia | allow PC\juanca", "juanca"),
            (@"unsafe-file-acl C:\Program Files\Vigia\Vigia.exe | allow BUILTIN\Usuarios", "Vigia.exe"),
            (@"reparse-root C:\Program Files\Vigia", "enlace"),
            (@"reparse-file C:\Program Files\Vigia\versiones\x", "enlace"),
            (@"file-limit C:\Program Files\Vigia", "demasiados archivos"),
            (@"missing-directory C:\Program Files\Vigia", "no encontré"),
            (@"cannot-verify-acl C:\Program Files\Vigia | IOException: en uso", "antivirus"),
        })
        {
            var tag = why.Split(' ')[0];
            var txt = AclRazon(why);
            Case(txt.Contains(debe), $"«{tag}»: el motivo dice lo que importa ({debe})");
            Case(!txt.Contains("-acl") && !txt.Contains("unsafe"), $"«{tag}»: no se le muestra la etiqueta interna");
            var faltan = L.SinTraducir(txt);
            // El instalador capitaliza la frase antes de traducirla (Sentence), así que hay que probar las dos formas.
            faltan.AddRange(L.SinTraducir(char.ToUpperInvariant(txt[0]) + txt[1..]));
            Case(faltan.Count == 0, $"«{tag}»: traducido en todos los idiomas" + (faltan.Count > 0 ? " — falta " + faltan[0] : ""));
        }

        ArribaPlanTest(Case);   // C:\ o Archivos de programa con permisos de más: el plan de «Arreglar y seguir»

        if (!Native.IsAdmin) { Console.WriteLine("acl-test: los permisos reales necesitan una consola de administrador (pone de dueño a Administradores, como al instalar). Esa parte no se probó."); return fails == 0 ? 2 : 1; }
        var tmp = Path.Combine(Path.GetTempPath(), "vigia-acltest-" + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            Directory.CreateDirectory(Path.Combine(tmp, "versiones", "0.21.0"));
            File.WriteAllText(Path.Combine(tmp, "versiones", "0.21.0", "Vigia.exe"), "x");
            Case(Acl.Problem(tmp) is not null, "carpeta temporal sin proteger: se detecta");
            Acl.Protect(tmp); Acl.ResetChildren(tmp);
            Case(Acl.Problem(tmp) is null, "protegida: solo SYSTEM y Administradores escriben");
            // El chequeo completo (el que paraba la instalación con «unsafe-install-acl») mira también los ancestros.
            // En una carpeta temporal del perfil el ancestro es del usuario, así que aquí debe dar un motivo con
            // carpeta y cuenta, y traducirse a algo que el usuario pueda arreglar.
            var real = StartupPolicy.ProtectionProblem(tmp);
            Case(real is { } r1 && r1.StartsWith("unsafe-ancestor-acl ") && r1.Contains(" | "), "el motivo real trae etiqueta, carpeta y cuenta: " + (real ?? "null"));
            Case(real is { } r2 && AclRazon(r2) is { } t2 && !t2.Contains("unsafe") && t2.Contains("Propiedades") && L.SinTraducir(t2).Count == 0, "y se le cuenta al usuario sin etiquetas y traducido");
            var users = new System.Security.Principal.SecurityIdentifier(System.Security.Principal.WellKnownSidType.BuiltinUsersSid, null);
            var f = new FileInfo(Path.Combine(tmp, "versiones", "0.21.0", "Vigia.exe"));
            var fs = f.GetAccessControl();
            fs.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(users, System.Security.AccessControl.FileSystemRights.Modify, System.Security.AccessControl.AccessControlType.Allow));
            f.SetAccessControl(fs);
            Case(Acl.Problem(tmp) is { } p1 && p1.Contains("Vigia.exe"), "un archivo con «Usuarios: modificar» se detecta");
            Acl.ResetChildren(tmp);
            Case(Acl.Problem(tmp) is null, "rehacer permisos lo quita");
            var link = Path.Combine(tmp, "versiones", "enlace");
            Directory.CreateSymbolicLink(link, Path.GetTempPath());
            Case(Acl.Problem(tmp) is { } p2 && p2.Contains("enlace"), "un enlace dentro se detecta");
            var threw = false;
            try { Acl.ResetChildren(tmp); } catch (InvalidOperationException) { threw = true; }
            Case(threw, "rehacer permisos no sigue enlaces (se niega)");
            Directory.Delete(link);
            var j = Path.Combine(Path.GetTempPath(), "vigia-acltest-j-" + Guid.NewGuid().ToString("N")[..8]);
            Directory.CreateSymbolicLink(j, tmp);
            threw = false;
            try { Acl.Protect(j); } catch (InvalidOperationException) { threw = true; }
            Case(threw, "no se instala en una carpeta que es un enlace");
            Directory.Delete(j);
            ArribaRealTest(Case, tmp);
            // La reparación antes de rendirse. En Archivos de programa los ancestros son de confianza (como en la
            // instalación real), así que un archivo con permisos sueltos debe rehacerse y la instalación seguir.
            var pf = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "vigia-acltest-" + Guid.NewGuid().ToString("N")[..8]);
            try
            {
                Directory.CreateDirectory(Path.Combine(pf, "versiones", "0.21.0"));
                var fe = Path.Combine(pf, "versiones", "0.21.0", "Vigia.exe");
                File.WriteAllText(fe, "x");
                Acl.Protect(pf); Acl.ResetChildren(pf);
                Case(StartupPolicy.ProtectionProblem(pf) is null, "en Archivos de programa y protegida: el chequeo completo pasa");
                var fi = new FileInfo(fe); var sec = fi.GetAccessControl();
                sec.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(users, System.Security.AccessControl.FileSystemRights.Modify, System.Security.AccessControl.AccessControlType.Allow));
                fi.SetAccessControl(sec);
                Case(StartupPolicy.ProtectionProblem(pf) is { } pp3 && pp3.StartsWith("unsafe-file-acl") && pp3.Contains("Vigia.exe"), "un archivo con permisos sueltos lo ve el chequeo completo");
                Case(AclStop(pf) is null, "y el instalador lo repara en vez de rendirse");
            }
            finally { try { DeleteTree(pf, quiet: true); } catch { } }
        }
        catch (Exception e) { fails++; Console.WriteLine("FAIL " + e.Message); }
        finally { try { DeleteTree(tmp, quiet: true); } catch { } }
        Console.WriteLine(fails == 0 ? "acl-test: todo bien" : $"acl-test: {fails} fallos");
        return fails == 0 ? 0 : 1;
    }

    /// <summary>--permisos: dice si la carpeta de Vigia está como debe y, si no, qué pasa, en qué carpeta y qué cuenta
    /// lo causa. Solo lee: no cambia nada. Es lo que hay que pedirle a alguien al que le salió el aviso de permisos.</summary>
    internal static int AclReport()
    {
        var root = Layout.Root;
        Console.WriteLine("Carpeta de Vigia: " + root);
        if (!Directory.Exists(root)) { Console.WriteLine("No existe: Vigia no está instalada en este PC."); return 2; }
        Console.WriteLine("estado.json: " + (File.Exists(Layout.StateFile) ? "sí" : "no"));
        Console.WriteLine("Dentro de la carpeta: " + (Acl.Problem(root) ?? "bien"));
        for (var d = new DirectoryInfo(root).Parent; d is not null; d = d.Parent)
        {
            string quien;
            try { quien = StartupPolicy.AclReason(d.GetAccessControl(), StartupPolicy.AncestorMask) ?? "bien"; }
            catch (Exception e) { quien = "no se pudo leer: " + e.GetType().Name; }
            Console.WriteLine($"  {d.FullName} → {quien}");
        }
        var todo = StartupPolicy.ProtectionProblem(root);
        Console.WriteLine("Chequeo completo: " + (todo ?? "bien"));
        if (todo is not null)
        {
            Console.WriteLine();
            Console.WriteLine("Esto es lo que diría el instalador:");
            Console.WriteLine("  " + char.ToUpperInvariant(AclRazon(todo)[0]) + AclRazon(todo)[1..]);
        }
        Console.WriteLine();
        Console.WriteLine("Registro: " + Layout.LogDir);
        return todo is null ? 0 : 1;
    }

    /// <summary>Comprueba que la carpeta de Vigia quedó protegida de verdad. Devuelve null si está bien, o el motivo
    /// ya dicho para el usuario. Lo que el instalador puede arreglar (un archivo con permisos sueltos, o permisos que
    /// no se pudieron leer porque algo los tenía abiertos) se rehace una vez y se vuelve a comprobar; lo que no
    /// depende de nosotros (los permisos de Archivos de programa, un enlace) se cuenta tal cual, con la carpeta y la
    /// cuenta que lo causa. El motivo técnico completo queda siempre en el registro.</summary>
    static string? AclStop(string root)
    {
        for (var intento = 1; ; intento++)
        {
            if (StartupPolicy.ProtectionProblem(root) is not { } why) return null;
            Log($"permisos (intento {intento}): {why}");
            var tag = why.Split(' ')[0];
            if (intento >= 2 || tag is not ("unsafe-file-acl" or "unsafe-root-acl" or "cannot-verify-acl")) return AclRazon(why);
            Thread.Sleep(1500);   // suele ser el antivirus con un archivo recién copiado abierto
            try { Acl.Protect(root); Acl.ResetChildren(root); }
            catch (Exception e) { Log("permisos: no se pudieron rehacer: " + e.Message); return AclRazon(why); }
        }
    }

    /// <summary>El motivo que devuelve ProtectionProblem, dicho para el usuario: qué pasa, en qué carpeta, qué cuenta
    /// lo causa y qué tocar. Sin esto el instalador solo mostraba la etiqueta interna «unsafe-install-acl».</summary>
    internal static string AclRazon(string why)
    {
        var sp = why.IndexOf(' ');
        var tag = sp < 0 ? why : why[..sp];
        var resto = sp < 0 ? "" : why[(sp + 1)..];
        var bar = resto.IndexOf(" | ");
        var donde = (bar < 0 ? resto : resto[..bar]).Trim();
        var quien = bar < 0 ? "" : resto[(bar + 3)..].Trim();
        var dueno = quien.StartsWith("owner ");
        var cuenta = dueno || quien.StartsWith("allow ") ? quien[6..] : "";
        const string Cierra = "Cierra Vigia y los programas que estén usando esa carpeta (el antivirus incluido) y vuelve a intentarlo.";
        var sigue = cuenta.Length > 0 ? $"Ahí «{cuenta}» sigue pudiendo cambiar lo que hay dentro. " : "";
        return tag switch
        {
            "unsafe-ancestor-acl" when dueno && cuenta.Length > 0 =>
                $"el dueño de {donde} no es Windows. Ahora es «{cuenta}», así que esa cuenta puede cambiar o reemplazar los archivos de Vigia. "
                + "Vigia se abre como administrador y no se instala en una carpeta así. "
                + "Abre las Propiedades de esa carpeta, pestaña Seguridad › Avanzada, pon de dueño a Administradores y vuelve a intentarlo.",
            "unsafe-ancestor-acl" when cuenta.Length > 0 =>
                $"los permisos de {donde} no son los de fábrica de Windows. Ahí «{cuenta}» puede borrar o renombrar lo que hay dentro, y con eso cambiar los archivos de Vigia. "
                + "Vigia se abre como administrador y no se instala en una carpeta así. "
                + "Abre otra vez el instalador y dale a «Arreglar y seguir»: solo le quita a esa carpeta el permiso de borrar y renombrar.",
            "unsafe-ancestor-acl" =>
                $"los permisos de {donde} no son los de fábrica de Windows. Vigia se abre como administrador y no se instala en una carpeta así. "
                + "Abre las Propiedades de esa carpeta, pestaña Seguridad, y deja solo a SYSTEM, Administradores y TrustedInstaller.",
            "unsafe-root-acl" => $"no pude dejar protegida la carpeta {donde}. " + sigue + Cierra,
            "unsafe-file-acl" => $"un archivo de la carpeta de Vigia quedó con permisos sueltos: {donde}. " + sigue + Cierra,
            "reparse-root" or "reparse-directory" => $"{donde} es un enlace a otro sitio, y Vigia no se instala a través de un enlace. Quita ese enlace y vuelve a intentarlo.",
            "reparse-file" => $"dentro de la carpeta de Vigia hay un enlace a otro sitio: {donde}. Quita ese enlace y vuelve a intentarlo.",
            "file-limit" => $"la carpeta {donde} tiene demasiados archivos para comprobarlos todos. Quita Vigia con el «Instalador de Vigia» que tienes en Inicio y vuelve a instalarla.",
            "missing-directory" => $"no encontré la carpeta {donde}, así que no se instaló nada. Vuelve a intentarlo.",
            "cannot-verify-acl" => $"no pude leer los permisos de la carpeta de Vigia: {quien}. Suele ser el antivirus o un programa con un archivo abierto. Cierra lo que tengas abierto, reinicia el PC y vuelve a intentarlo.",
            _ => $"los permisos de la carpeta de Vigia no son los que deben ser: {why}.",
        };
    }

    // ---------------------------------------------------------------- de dónde salen los archivos

    /// <summary>GitHub o una carpeta (instalación sin conexión). Todo se copia primero a la carpeta protegida.</summary>
    sealed class Source(HttpClient? http, Release? rel, string? offline)
    {
        public Version? Tag => rel?.Version;

        public async Task<string> Fetch(string name, long max, bool quiet = true, long? size = null, string? sha = null)
        {
            Directory.CreateDirectory(Layout.Downloads);
            var dest = Path.Combine(Layout.Downloads, name);
            // ya está en la carpeta protegida y coincide con el manifiesto firmado (lo bajó el Puente anterior antes de
            // cederle el sitio a este): no se baja otra vez. Quien llama comprueba igual tamaño, huella y firma.
            if (sha is not null && size is { } want && File.Exists(dest) && new FileInfo(dest).Length == want
                && string.Equals(Sha256(dest), sha, StringComparison.OrdinalIgnoreCase))
            {
                Log($"{name}: ya estaba bajado y coincide con el manifiesto");
                return dest;
            }
            if (offline is not null)
            {
                var src = new FileInfo(Path.Combine(offline, name));
                if (!src.Exists) throw new InvalidOperationException($"falta {name} en {offline}.");
                if (src.Length > max) throw new InvalidOperationException($"{name} es más grande de lo normal.");
                File.Copy(src.FullName, dest, overwrite: true);   // se comprueba la copia, no el original
                return dest;
            }
            var a = rel!.Direct is { } direct ? await Net(() => HeadAsset(http!, direct, name)) : rel.Asset(name);
            if (a.Size > max) throw new InvalidOperationException($"{name} es más grande de lo normal.");
            if (size is { } s && a.Size != s) throw new InvalidOperationException($"{name} no tiene el tamaño que dice el manifiesto.");
            await Download(http!, a, dest, quiet);
            return dest;
        }

        public bool Has(string name) => offline is not null ? File.Exists(Path.Combine(offline, name)) : rel!.Direct is not null || rel.Assets.Any(x => x.Name == name);
    }

    static async Task<(Manifest M, Source Src)> Open(HttpClient http, string? offline)
    {
        Source src;
        if (offline is not null) src = new Source(null, null, Path.GetFullPath(offline));
        else src = new Source(http, await Net(() => LatestOrDirect(http)), null);
        if (!src.Has(ManifestName))
            throw new InvalidOperationException("esta versión no trae el manifiesto firmado que pide este instalador. No se instaló nada.");
        var mf = await src.Fetch(ManifestName, MaxManifest);
        var sf = await src.Fetch(ManifestName + ".sig", 4096);
        var m = ParseManifest(File.ReadAllBytes(mf), File.ReadAllText(sf));
        if (src.Tag is { } tag && tag != m.Version)
            throw new InvalidOperationException($"la versión publicada ({tag}) no coincide con su manifiesto ({m.Version}).");
        return (m, src);
    }

    /// <summary>Baja (o copia) una pieza y comprueba tamaño, SHA-256 del manifiesto y su firma propia.</summary>
    static async Task<string> FetchVerified(Source src, PkgFile f, bool quiet)
    {
        var path = await src.Fetch(f.Name, f.Size, quiet, f.Size, f.Sha256);
        var sig = await src.Fetch(f.Name + ".sig", 4096);
        if (new FileInfo(path).Length != f.Size || !string.Equals(Sha256(path), f.Sha256, StringComparison.OrdinalIgnoreCase) || !Verify(path, File.ReadAllText(sig)))
        {
            try { File.Delete(path); } catch { }
            throw new InvalidOperationException($"{f.Name} no coincide con la publicación firmada; no se instaló nada.");
        }
        return path;
    }

    // ---------------------------------------------------------------- instalar / actualizar / migrar

    static async Task<int> InstallFlow(int? waitPid, string? offline, bool repair)
    {
        // Primera instalación: antes de bajar nada se dice qué datos manda Vigia y se deja apagarlos (lo pide SignPath).
        // Las actualizaciones no preguntan: eso ya se cambia en Configuración › Datos de uso.
        bool? datos = null;
        if (!File.Exists(Layout.StateFile) && LegacyVersion() is null)
        {
            datos = AskPrivacy();
            if (datos is null) { Log("instalación cancelada en «Datos de uso»: no se cambió nada"); return 1; }
        }
        Ui.Show("Buscando actualizaciones…", "Mirando la última versión publicada.", double.NaN);
        PrepareRoot();
        using var busy = Exclusive();
        var st = State.Load();
        Recover(st);
        CleanPending(st);

        using var http = Http();
        var (m, src) = await Open(http, offline);
        if (m.Version < st.MinAllowed)
            throw new InvalidOperationException($"la versión {m.Version} es más vieja que la mínima segura ({st.MinAllowed}); no se instala.");
        if (st.Highest is { } hi && m.Version < hi)
            throw new InvalidOperationException($"se ofreció la {m.Version}, más vieja que la {hi} que ya se instaló aquí. Un manifiesto viejo no puede volver atrás.");
        if (m.MinVersion is { } mv && (st.Floor is null || mv > st.Floor))
        {
            // lo que dice un manifiesto bien firmado sobre versiones inseguras se guarda ya, aunque la instalación
            // falle después: si no, un manifiesto viejo podría volver a meter una versión que ya se sabe insegura
            st.Floor = mv; st.Save();
        }

        if (PuenteChangeNeeded(m))
        {
            // Puente solo avanza con la publicación entera comprobada: antes de cambiarlo se baja y se comprueba el
            // paquete (tamaño, SHA-256 del manifiesto y su firma). Si el zip no vale, Puente se queda como estaba y
            // no cambia nada más; el Puente nuevo reutiliza este zip ya comprobado en vez de bajarlo otra vez.
            SpaceCheck(m.Package.Size);
            Ui.Show($"Comprobando Vigia {m.Version}", "Descargando y revisando la versión entera antes de cambiar nada.", double.NaN);
            await FetchVerified(src, m.Package, quiet: false);
            Log($"paquete {m.Version} comprobado antes de cambiar Puente");
        }
        await PlacePuente(m, src, st);

        var legacy = LegacyVersion();
        var cur = st.Current;
        var curDir = cur is null ? null : Layout.VersionDir(cur);
        var curOk = curDir is not null && Directory.Exists(curDir) && FilesProblem(curDir) is null;

        if (cur == m.Version && curOk && !repair)
        {
            // al día; aun así se termina una migración que quedó a medias y se dejan bien accesos e inicio
            Activate(st, m.Version, migrated: legacy);
            st.Save();
            Log($"al día ({m.Version})");
            if (waitPid is not null) { CloseVigia(waitPid); LaunchVigia(); return 0; }
            if (!Ui.Active || Ui.Choose("Vigia está al día", $"Tienes la versión {m.Version}, que es la última.", "Abrir Vigia", "Cerrar") == 0) { if (Ui.Active) LaunchVigia(); }
            return 0;
        }

        var from = cur ?? legacy;
        Ui.Show(from is null ? $"Instalando Vigia {m.Version}" : $"Actualizando a Vigia {m.Version}",
            from is null ? "Preparando la descarga." : $"Tienes la {from}.", double.NaN);
        SpaceCheck(m.Package.Size);

        Journal.Write("install", m.Version, cur, "descarga");
        var zip = await FetchVerified(src, m.Package, quiet: false);

        Journal.Write("install", m.Version, cur, "preparando");
        Ui.Show($"Preparando Vigia {m.Version}", "Descomprimiendo y revisando cada archivo.", double.NaN);
        var stage = Layout.StagingDir(m.Version);
        DeleteTree(stage);
        SafeExtract(zip, stage);
#if PUENTE_TEST
        TestHooks.Av("extraido", stage);
#endif
        // un antivirus puede quitar o bloquear un archivo justo después de escribirlo: se mira que esté todo antes de seguir
        Paso("revisar lo descomprimido");
        if (Gone(zip, stage) is { } lost) { Log("antivirus: falta tras descomprimir: " + lost); DeleteTree(stage, quiet: true); throw Quarantined(lost); }
        var got = FileVersion(Path.Combine(stage, "Vigia.exe"));
        if (got != m.Version) throw new InvalidOperationException($"el paquete dice ser {m.Version} pero trae {got?.ToString() ?? "nada"}.");
        WriteFileList(stage);
        Acl.ResetChildren(stage);
        if (Acl.Problem(stage) is { } why) throw new InvalidOperationException("la carpeta nueva no quedó protegida (" + why + ").");

        var target = Layout.VersionDir(m.Version);
        var aside = Aside(target);
        if (Directory.Exists(aside)) DeleteTree(aside, quiet: true);   // de un corte viejo que Recover ya no necesitaba
        var closed = false;
        try
        {
            if (Directory.Exists(target))
            {
                // la misma versión (reparar): se aparta y se guarda hasta que la nueva pase la prueba;
                // si está abierta, primero se cierra Vigia
                // si el servicio de sensores no se paró, sigue usando esta carpeta: no se aparta (Puente no mata un servicio)
                if (cur == m.Version)
                {
                    closed = true;
                    if (!CloseVigia(waitPid))
                        throw new InvalidOperationException("el servicio Sensores de Vigia no se detuvo a tiempo; no se tocó nada. Inténtalo de nuevo en un momento.");
                }
                Journal.Write("install", m.Version, cur, "apartando");
                MoveDir(target, aside);
            }
            MoveDir(stage, target);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // un archivo de la versión en uso estaba abierto por otro programa: se deja todo como estaba
            if (!Directory.Exists(target) && Directory.Exists(aside)) MoveDir(aside, target);
            DeleteTree(stage, quiet: true);
            Journal.Clear();
            if (closed && Native.IsAdmin && !Layout.Test) StartSensors();
            Log("reparación: un archivo estaba en uso (" + e.Message + ")");
            throw new InvalidOperationException("otro programa tiene abierto un archivo de Vigia; no se cambió nada. A veces es el antivirus revisando los archivos nuevos. Espera un minuto (o reinicia) y vuelve a intentarlo.");
        }

        Journal.Write("install", m.Version, cur, "verificando");
        Ui.Show($"Comprobando Vigia {m.Version}", "Viendo que abre bien antes de cambiar nada.", double.NaN);
#if PUENTE_TEST
        TestHooks.Av("movido", target);
#endif
        if (HealthCheck(target) is { } bad)
        {
            Log("la versión nueva no pasó la prueba: " + bad);
            if (Directory.Exists(aside)) { DeleteTree(target, quiet: true); MoveDir(aside, target); }   // vuelve tal cual estaba
            else if (cur != m.Version) DeleteTree(target, quiet: true);
            Journal.Clear();
            if (closed && Native.IsAdmin && !Layout.Test) StartSensors();
            throw new InvalidOperationException(NoArranco(bad, fresh: cur is null && legacy is null));
        }

        CloseVigia(waitPid);
        Ui.Lock(true);
        Journal.Write("install", m.Version, cur, "activando");
        if (cur is not null && cur != m.Version) st.Previous = cur;
        st.Current = m.Version;
        if (st.Highest is null || m.Version > st.Highest) st.Highest = m.Version;
        st.Save();                                   // el cambio de verdad: un archivo, de una vez
        Activate(st, m.Version, migrated: legacy);
        st.Save();
        if (datos is bool on) WritePrivacy(on);     // antes de abrir Vigia: lo primero que hace es leerlo
        Journal.Clear();
        Ui.Lock(false);
        if (Directory.Exists(aside)) DeleteTree(aside, quiet: true);
        CleanOldVersions(st);
        try { File.Delete(zip); } catch { }

        Log($"instalada {m.Version} (antes {from?.ToString() ?? "ninguna"}{(legacy is not null ? ", migrada desde la carpeta vieja" : "")})");
        Ui.Show($"Listo: Vigia {m.Version}", legacy is not null
            ? "Ahora vive en Archivos de programa. Tus ajustes y copias siguen donde estaban."
            : st.Previous is { } p ? $"La {p} quedó guardada por si quieres volver a ella." : "Tienes accesos en el Escritorio y en Inicio.", 1.0);
        if (Ui.Active || waitPid is not null)
        {
            var seen = Native.ProcessTable();
            Paso("abrir Vigia");
            LaunchVigia();
            if (Ui.Active) Thread.Sleep(2500);
            NuevosProcesos("al abrir Vigia", seen);
        }
        return 0;
    }

    /// <summary>Crea %ProgramFiles%\Vigia con sus permisos, o los arregla si alguien los cambió.</summary>
    static void PrepareRoot()
    {
        var root = Layout.Root;
        for (var d = new DirectoryInfo(Path.GetDirectoryName(root)!); d is not null; d = d.Parent)
            if (d.Exists && (d.Attributes & FileAttributes.ReparsePoint) != 0 && !Layout.Test)
                throw new InvalidOperationException($"{d.FullName} es un enlace; no se instala ahí.");
        var fresh = !Directory.Exists(root);
        if (!fresh && (new DirectoryInfo(root).Attributes & FileAttributes.ReparsePoint) != 0)
            throw new InvalidOperationException($"{root} es un enlace; no se instala ahí.");
        if (!fresh && !File.Exists(Layout.StateFile) && Directory.EnumerateFileSystemEntries(root).Any())
        {
            // Se mira antes de cancelar los borrados pendientes: que Windows los tenga anotados es justo lo que
            // demuestra que esos archivos los dejó un «quitar» nuestro.
            if (!OldUninstallLeftover(root))
                throw new InvalidOperationException($"ya hay una carpeta {root} que no es de Vigia. No se toca: muévela o bórrala tú y vuelve a intentarlo.");
            // Restos de un quitar anterior: Puente.exe esperando al reinicio (hasta Puente 2.0.9) o, si un archivo
            // seguía en uso al quitar, versiones\<v>\… (antes de 2.0.11 sus carpetas quedaban vacías tras reiniciar).
            // Instalar paraba aquí con «no es de Puente». Son nuestros: se quitan y se sigue.
            var me = Environment.ProcessPath!;
            foreach (var e in Directory.EnumerateFileSystemEntries(root).ToList())
            {
                if (Layout.Same(e, me) || Layout.Same(e, Layout.LogDir)) continue;
                if (Directory.Exists(e))
                {
                    // si algo sigue en uso no se cancela nada: el reinicio lo termina de quitar
                    if (!DeleteTree(e, quiet: true))
                        throw new InvalidOperationException("quedan archivos de la Vigia que quitaste antes y siguen en uso. Reinicia el PC y vuelve a intentarlo.");
                }
                else try { File.Delete(e); } catch (Exception x) { Log("restos del quitar anterior: " + x.Message); }
            }
            Log("restos de un quitar anterior: quitados");
        }
        // Lo que Windows tenga pendiente de borrar ahí al reiniciar (un «quitar» viejo) se cancela antes de instalar:
        // si no, el próximo reinicio borraría el Puente nuevo y Vigia quedaría rota.
        CancelPendingDeletes(root);
        Directory.CreateDirectory(root);
        if (fresh || Acl.Problem(root) is not null || !Layout.Test && StartupPolicy.ProtectionProblem(root) is not null)
        {
            Acl.Protect(root);
            Acl.ResetChildren(root);
            if (Acl.Problem(root) is { } why) throw new InvalidOperationException("no pude dejar protegida la carpeta de Vigia (" + why + ").");
            // C:\ o Archivos de programa con permisos de más: se ofrece arreglarlos (solo esa carpeta) en vez de rendirse
            if (!Layout.Test && AclStop(root) is { } stop)
            {
                if (!ArreglarArriba(root)) throw new InvalidOperationException(stop);
                if (AclStop(root) is { } stop2) throw new InvalidOperationException(stop2);
            }
            if (!fresh) Log("permisos de la carpeta de Vigia rehechos");
        }
        if (!Layout.Test)
        {
            // registros: solo administradores escriben (lo que diga el registro no da permisos a nada, pero que no lo cambie cualquiera)
            var pd = Path.GetDirectoryName(Layout.LogDir)!;
            Directory.CreateDirectory(Layout.LogDir);
            if (Acl.Problem(pd, 200) is not null) { try { Acl.Protect(pd); } catch (Exception e) { Log("permisos de ProgramData: " + e.Message); } }
        }
    }

    static void SpaceCheck(long pkg)
    {
        try
        {
            var free = new DriveInfo(Path.GetPathRoot(Layout.Root)!).AvailableFreeSpace;
            if (free < pkg * 5) throw new InvalidOperationException($"falta espacio en el disco: se necesitan unos {Mb(pkg * 5)} MB libres.");
        }
        catch (ArgumentException) { }
    }

    /// <summary>Uno a la vez: dos Puentes cargarían cada uno su estado y se pisarían diario, descargas y versiones.</summary>
    static FileStream Exclusive() => Acl.Lock(Layout.Root)
        ?? throw new InvalidOperationException("El instalador de Vigia ya está instalando, reparando o quitando Vigia en otra ventana. Espera a que termine y vuelve a intentarlo.");

    /// <summary>Dónde se guarda la versión que se está reparando mientras se prueba la nueva.</summary>
    internal static string Aside(string versionDir) => versionDir + ".apartada";

    /// <summary>Si la vez anterior se cortó, se termina o se deshace según en qué paso iba.</summary>
    static void Recover(State st)
    {
        if (Journal.Read() is not { } j) return;
        Log($"diario pendiente: {j.Op} {j.Target} en «{j.Phase}»");
        var dir = Layout.VersionDir(j.Target);
        var aside = Aside(dir);
        if (Directory.Exists(aside) && (j.Phase != "activando" || FilesProblem(dir) is not null))
        {
            // reparación cortada antes de terminar: vuelve la carpeta que había (la nueva no llegó a pasar la prueba)
            if (Directory.Exists(dir)) DeleteTree(dir, quiet: true);
            if (!Directory.Exists(dir)) { MoveDir(aside, dir); Log($"la {j.Target} que se estaba reparando volvió a su sitio"); }
        }
        else if (Directory.Exists(aside)) DeleteTree(aside, quiet: true);
        if (j.Phase == "activando" && st.Current == j.Target)
        {
            if (FilesProblem(dir) is null) { Activate(st, j.Target, migrated: LegacyVersion()); st.Save(); }
            else if (st.Previous is { } p && p >= st.MinAllowed && FilesProblem(Layout.VersionDir(p)) is null)   // nunca por debajo del mínimo seguro
            {
                st.Current = p; st.Previous = null; st.Save(); Activate(st, p, migrated: null); st.Save();
                Log($"la {j.Target} quedó mal tras el corte; se volvió a la {p}");
            }
        }
        else if (st.Current != j.Target && st.Previous != j.Target)
        {
            DeleteTree(dir, quiet: true);   // nunca llegó a estar activa
        }
        DeleteTree(Layout.StagingDir(j.Target), quiet: true);
        Journal.Clear();
    }

    /// <summary>
    /// ¿Este manifiesto trae un Puente que hay que poner (y no es este mismo, recién relanzado)? Uno más nuevo, o uno con
    /// el mismo número pero otra compilación: un Puente de prueba con el número de la próxima versión se quedaba para
    /// siempre, porque el publicado traía el mismo número y nunca lo reemplazaba.
    /// </summary>
    static bool PuenteChangeNeeded(Manifest m)
    {
        if (m.Puente is null || m.PuenteVersion is null) return false;
        var target = Layout.PuenteExe;
        var have = File.Exists(target) ? FileVersion(target) : null;
        if (have is not null && (have > m.PuenteVersion || have == m.PuenteVersion && SameBuild(target, m.Puente))) return false;
        return !(_args.Contains("--relaunched") && Layout.Same(Environment.ProcessPath!, target));
    }

    /// <summary>
    /// Puente se pone en Program Files desde una copia comprobada; nunca baja a una versión más vieja.
    /// Solo se cambia si la publicación entera ya se comprobó (InstallFlow baja antes el paquete) y si el Puente nuevo
    /// arranca en este PC y acepta esa misma publicación con sus propias claves: así nunca queda un Puente que no
    /// confía en la versión que vino a instalar. Si algo falla al cambiarlo, vuelve el que había.
    /// </summary>
    /// <summary>¿El Puente instalado es byte a byte el que trae el manifiesto firmado?</summary>
    static bool SameBuild(string file, PkgFile f)
    {
        try { return string.Equals(Sha256(file), f.Sha256, StringComparison.OrdinalIgnoreCase); } catch { return false; }
    }

    const string PrivacyUrl = "https://vigiaos.vercel.app/privacidad.html";

    /// <summary>
    /// «Datos de uso anónimos» al instalar por primera vez. true = se mandan (de fábrica), false = «No mandar datos»,
    /// null = se cerró la ventana (no se instala). Sin ventana (--quiet) vale lo de fábrica salvo --sin-datos.
    /// </summary>
    static bool? AskPrivacy()
    {
        if (_args.Contains("--sin-datos")) return false;
        if (_args.Contains("--relaunched") || !Ui.Active) return true;
        while (true)
        {
            switch (Ui.Choose("Datos de uso anónimos",
                "Vigia manda una vez al día qué pantallas usas y los errores que tenga, sin tus archivos, tu nombre ni el del PC. Lo puedes apagar aquí o cuando quieras en Configuración.",
                "Seguir", "No mandar datos", "Ver privacidad"))
            {
                case 0: return true;
                case 1: Log("datos de uso: «No mandar datos»"); return false;
                case 2: OpenUrl(PrivacyUrl); break;
                default: return null;
            }
        }
    }

    /// <summary>Deja la elección en Program Files (solo administradores escriben ahí). Si no se puede guardar un «no», no se sigue.</summary>
    static void WritePrivacy(bool on)
    {
        var json = $"{{\"reportes\":{(on ? "true" : "false")},\"fecha\":\"{DateTime.UtcNow:o}\"}}";
        var tmp = Layout.PrivacyFile + ".nuevo";
        try { File.WriteAllText(tmp, json); File.Move(tmp, Layout.PrivacyFile, overwrite: true); }
        catch (Exception e)
        {
            try { File.Delete(tmp); } catch { }
            Log("datos de uso: no se pudo guardar la elección: " + e.Message);
            if (!on) throw new InvalidOperationException("no pude guardar «No mandar datos» en la carpeta de Vigia. Vuelve a intentarlo.");
            return;
        }
        Log("datos de uso al instalar: " + (on ? "encendidos" : "apagados"));
    }

    static async Task PlacePuente(Manifest m, Source src, State st)
    {
        await PlacePuenteCore(m, src, st);
        RetireOldName();
    }

    /// <summary>
    /// Hasta Puente 2.0.10 el instalador vivía como Puente.exe. Cuando ya está Vigia-Setup.exe, se quita el viejo
    /// (solo si es nuestro). Si es justo el que está en marcha (lo abrió una Vigia vieja), no se toca mientras corre:
    /// renombrarlo hacía caer la instalación a mitad (2.0.11). Queda anotado para borrarse al reiniciar y, si no, lo
    /// quita el siguiente arranque del instalador.
    /// </summary>
    static void RetireOldName()
    {
        var old = Layout.OldPuenteExe;
        try
        {
            if (!File.Exists(old) || !File.Exists(Layout.PuenteExe) || !OurPuente(old)) return;
            if (!Layout.Same(Environment.ProcessPath!, old)) { try { File.Delete(old); Log("Puente.exe viejo quitado (ahora es " + Layout.SetupName + ")"); return; } catch { } }
            ScheduleDelete(old);
            Log("Puente.exe viejo en uso: se borra al reiniciar o la próxima vez");
        }
        catch (Exception e) { Log("Puente.exe viejo: " + e.Message); }
    }

    static async Task PlacePuenteCore(Manifest m, Source src, State st)
    {
        var me = Environment.ProcessPath!;
        var target = Layout.PuenteExe;
        var mine = Layout.Same(me, target);
        var have = File.Exists(target) ? FileVersion(target) : null;

        if (m.Puente is null || m.PuenteVersion is null)
        {
            if (!File.Exists(target)) { File.Copy(me, target); Log("Puente copiado a " + target); }
            return;
        }
        if (have is not null && have > m.PuenteVersion)
        {
            Log($"Puente instalado ({have}) es más nuevo que el publicado ({m.PuenteVersion}); se queda");
            return;   // más nuevo: no se cambia (nunca hacia atrás)
        }
        if (have is not null && have == m.PuenteVersion && SameBuild(target, m.Puente)) return;   // el mismo publicado
        if (_args.Contains("--relaunched") && mine) return;
        if (have is not null && have == m.PuenteVersion) Log($"Puente {have} instalado no es el publicado con ese número; se pone el publicado");
        if (have is null && Layout.Same(me, Layout.OldPuenteExe) && SameBuild(me, m.Puente))
        {
            // lo abrió un Puente viejo, que lo dejó como Puente.exe: es el publicado, se copia con el nombre de ahora
            File.Copy(me, target);
            Log($"Puente {m.PuenteVersion} copiado a " + target);
            return;
        }

        var tmp = await FetchVerified(src, m.Puente, quiet: true);
        if (FileVersion(tmp) != m.PuenteVersion) { File.Delete(tmp); throw new InvalidOperationException("el instalador nuevo no trae la versión que dice su manifiesto."); }
        if (NewPuenteProblem(tmp, m) is { } why)
        {
            try { File.Delete(tmp); } catch { }
            Log($"Puente {m.PuenteVersion} no pasó la prueba: {why}");
            throw new InvalidOperationException($"el instalador {m.PuenteVersion} de esta versión no pasó la prueba en este PC ({why}); no se cambió nada.");
        }
        var old = Path.Combine(Layout.Root, "Vigia-Setup.old.exe");
        try { if (File.Exists(old)) File.Delete(old); } catch { }
        if (File.Exists(target)) File.Move(target, old);   // un .exe abierto se puede renombrar, no sobrescribir
        try { File.Move(tmp, target); }
        catch
        {
            if (!File.Exists(target) && File.Exists(old)) File.Move(old, target);   // vuelve el que había
            throw;
        }
        Log($"Puente {have?.ToString() ?? "nuevo"} -> {m.PuenteVersion}");
        if (mine && !Layout.Test)
        {
            // este proceso es el Puente viejo: sigue el nuevo (carga sus piezas por la ruta del .exe)
            var psi = new ProcessStartInfo(target) { UseShellExecute = false, WorkingDirectory = Layout.Root };
            foreach (var a in _args.Where(x => x != "--relaunched")) psi.ArgumentList.Add(a);
            psi.ArgumentList.Add("--relaunched");
            Process? p = null;
            try { p = Process.Start(psi); }
            catch (Win32Exception e)
            {
                // no se pudo abrir el nuevo: vuelve el que había y se sigue sin cambiar nada más
                try { File.Move(target, tmp, overwrite: true); if (File.Exists(old)) File.Move(old, target); } catch { }
                Log("no pude abrir el Puente nuevo: " + e.Message);
                throw new InvalidOperationException("no pude abrir el instalador nuevo; se dejó el que había y no se cambió nada.");
            }
            Ui.Close();
            p?.Dispose();
            Environment.Exit(0);
        }
    }

    /// <summary>
    /// Abre el Puente bajado (ya comprobado: tamaño, SHA-256 y firma) con --verify-manifest sobre la publicación que
    /// se está instalando, en la carpeta protegida de descargas. Tiene que arrancar, confiar en la clave que firmó el
    /// manifiesto y aceptar el paquete y a sí mismo. null = bien.
    /// </summary>
    static string? NewPuenteProblem(string exe, Manifest m)
    {
        try
        {
            var psi = new ProcessStartInfo(exe)
            {
                UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden,
                RedirectStandardOutput = true, RedirectStandardError = true, WorkingDirectory = Layout.Root,
            };
            psi.ArgumentList.Add("--verify-manifest");
            psi.ArgumentList.Add(Path.Combine(Layout.Downloads, ManifestName));
#if PUENTE_TEST
            // solo pruebas: el Puente nuevo con otras claves de confianza que el actual
            if (Environment.GetEnvironmentVariable("PUENTE_TEST_CHILD_PUBKEY") is { Length: > 40 } k) psi.Environment["PUENTE_TEST_PUBKEY"] = k;
#endif
            using var p = Process.Start(psi);
            if (p is null) return "no arrancó";
            var outTask = p.StandardOutput.ReadToEndAsync();
            var errTask = p.StandardError.ReadToEndAsync();
            if (!p.WaitForExit(120_000)) { try { p.Kill(true); } catch { } return "no terminó en 2 minutos"; }
            var text = outTask.Result + errTask.Result;
            if (p.ExitCode != 0 || !text.Contains($"manifiesto {m.Version}") || !text.Contains(": bien"))
                return $"no acepta esta publicación (código {p.ExitCode})";
            return null;
        }
        catch (Exception e) when (e is Win32Exception or IOException or InvalidOperationException) { return "no arrancó: " + e.Message; }
    }

    /// <summary>Después de cambiar de versión: accesos, Apps, inicio con Windows y retirada de lo viejo. Se puede repetir.</summary>
    static void Activate(State st, Version v, Version? migrated)
    {
        var exe = Path.Combine(Layout.VersionDir(v), "Vigia.exe");
        var seen = Native.ProcessTable();
        Paso("sensores");
        PrepareSensors(exe);
        Paso("accesos");
        try { Shortcuts(exe); } catch (Exception e) { Log("accesos: " + e.Message); }
        Paso("registro en Apps");
        try { RegisterApp(exe, v); } catch (Exception e) { Log("registro en Apps: " + e.Message); }
        if (migrated is not null) { st.Legacy ??= migrated.ToString(3); st.Save(); }
        var startupReady = false;
        Paso("inicio con Windows");
        try { AutoStartMigrate(exe); startupReady = true; } catch (Exception e) { Log("inicio con Windows: " + e.Message); }
        if (migrated is not null)
        {
            st.Legacy ??= migrated.ToString(3);
            if (startupReady) RetireLegacy(st); // never destroy a working source after failed task migration
        }
        NuevosProcesos("al activar", seen);
    }

    /// <summary>Cada paso con milisegundos: si algo del PC reacciona a la instalación, se ve en qué paso fue.</summary>
    static void Paso(string what) => Log($"paso: {what} ({DateTime.Now:HH:mm:ss.fff})");

    /// <summary>Anota los procesos que aparecieron desde <paramref name="before"/> y quién los abrió. Solo lectura.</summary>
    static void NuevosProcesos(string when, Dictionary<int, (string Name, int Parent)> before)
    {
        try
        {
            var n = Native.NewProcesses(before, Native.ProcessTable());
            Log($"procesos nuevos {when}: " + (n.Count == 0 ? "ninguno" : string.Join("; ", n.Take(25)) + (n.Count > 25 ? $"; y {n.Count - 25} más" : "")));
        }
        catch (Exception e) { Log($"procesos nuevos {when}: no se pudo mirar ({e.GetType().Name})"); }
    }

    // ---------------------------------------------------------------- integridad de una versión instalada

    // Solo ejecuta código de la versión ya verificada, bajo Program Files protegido.
    static void PrepareSensors(string exe)
    {
        if (Layout.Test) return; // los fixtures no son una instalación real
        if (StartupPolicy.ProtectionProblem(Layout.Root) is { } acl) throw new InvalidOperationException(AclRazon(acl));
#if !SENSOR_SERVICE
        // Compilación sin el servicio (SensorService=false): no se deja ningún servicio SYSTEM registrado.
        // Si una compilación de laboratorio lo dejó registrado, se quita siempre, aunque lo de PawnIO falle o tarde.
        try { RemoveSensors(); } catch (Exception e) { Log("sensores: quitar servicio: " + e.Message); }
#endif
        Ui.Show("Preparando sensores de Vigia", "Comprobando la dependencia oficial firmada PawnIO para leer la temperatura del procesador.", double.NaN);
        try
        {
            var dir = Path.GetDirectoryName(exe)!;
            if (FilesProblem(dir) is { } bad) { Log("sensores: integridad: " + bad); return; }
            using var p = Process.Start(new ProcessStartInfo(exe, "--setup-sensors")
                { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = dir });
            if (p is null) { Log("sensores: no se pudo iniciar la preparación"); return; }
            if (!p.WaitForExit(150_000)) { try { p.Kill(); } catch { } Log("sensores: tiempo agotado"); return; }
            Log(p.ExitCode == 0 ? "sensores: dependencia presente; lectura física pendiente de comprobar"
                : p.ExitCode == 4 ? "sensores: aplazado por juego abierto; reintentar con Reparar"
                : "sensores: preparación falló, código " + p.ExitCode + "; usar Reparar");
#if SENSOR_SERVICE
            InstallSensors(exe);   // aunque se aplace PawnIO: sin driver el servicio solo informa que no hay dato
#endif
        }
        catch (Exception e) { Log("sensores: " + e.Message); }
    }

    const string ListName = ".vigia-archivos.json";

    static void WriteFileList(string dir)
    {
        var root = Path.GetFullPath(dir).TrimEnd('\\') + '\\';
        var arr = new JsonArray();
        foreach (var f in Directory.EnumerateFiles(dir, "*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = 0 }).Order(StringComparer.OrdinalIgnoreCase))
        {
            var rel = f[root.Length..];
            if (rel.Equals(ListName, StringComparison.OrdinalIgnoreCase)) continue;
            arr.Add((JsonNode)new JsonObject { ["p"] = rel, ["n"] = new FileInfo(f).Length, ["h"] = Sha256(f) });
        }
        File.WriteAllText(Path.Combine(dir, ListName), new JsonObject { ["schema"] = 1, ["files"] = arr }.ToJsonString());
    }

    /// <summary>null si cada archivo está como se instaló y no apareció ningún .exe/.dll de más; si no, el motivo.</summary>
    internal static string? FilesProblem(string dir)
    {
        try
        {
            var list = Path.Combine(dir, ListName);
            if (!File.Exists(list)) return "sin lista de archivos";
            if (JsonNode.Parse(File.ReadAllText(list))?["files"] is not JsonArray arr || arr.Count == 0) return "lista vacía";
            var root = Path.GetFullPath(dir).TrimEnd('\\') + '\\';
            var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var n in arr)
            {
                var rel = (string?)n?["p"] ?? "";
                var full = Path.GetFullPath(Path.Combine(root, rel));
                if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) return "ruta rara en la lista";
                var fi = new FileInfo(full);
                if (!fi.Exists) return "falta " + rel;
                if ((fi.Attributes & FileAttributes.ReparsePoint) != 0) return rel + " es un enlace";
                if (fi.Length != (long?)n!["n"] || !string.Equals(Sha256(full), (string?)n["h"], StringComparison.OrdinalIgnoreCase)) return "cambió " + rel;
                known.Add(rel);
            }
            foreach (var f in Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories))
            {
                var rel = f[root.Length..];
                if (known.Contains(rel) || rel.Equals(ListName, StringComparison.OrdinalIgnoreCase)) continue;
                var ext = Path.GetExtension(f).ToLowerInvariant();
                if (ext is ".exe" or ".dll" or ".sys" or ".js" or ".html" or ".json" or ".ps1" or ".cmd" or ".bat") return "sobra " + rel;
            }
            return null;
        }
        catch (Exception e) { return "no se pudo revisar: " + e.Message; }
    }

    /// <summary>Abre la versión nueva con --install-check (como tu usuario, sin permisos) y espera que diga que está bien.</summary>
    static string? HealthCheck(string dir)
    {
        if (!Layout.Test && StartupPolicy.ProtectionProblem(Layout.Root) is { } acl) return "acl: " + acl;
        if (FilesProblem(dir) is { } p) return p;
        var exe = Path.Combine(dir, "Vigia.exe");
        if (Environment.GetEnvironmentVariable("PUENTE_TEST_SKIP_HEALTH") == "1" && Layout.Test) return null;
        // la primera vez que abre un programa nuevo, el antivirus lo puede frenar (revisión en la nube) o cortar: hasta 2 minutos y un reintento
        var wait = HealthWaitMs();
        for (var attempt = 1; ; attempt++)
        {
            int code;
            try
            {
                // --install-check solo lee, no cambia nada; hereda el token ya autorizado del instalador
                using var proc = Process.Start(new ProcessStartInfo(exe, "--install-check") { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = dir });
                if (proc is null) return "no abrió";
                // se espera a que suelte sus archivos: si no, la versión a medias no se puede borrar y se queda
                if (!proc.WaitForExit(wait)) { try { proc.Kill(entireProcessTree: true); proc.WaitForExit(15_000); } catch { } return "no terminó la prueba"; }
                code = proc.ExitCode;
            }
            catch (Win32Exception w) { return $"Windows no dejó abrir Vigia.exe (error {w.NativeErrorCode})"; }
            if (code == 0) return null;
            if (FilesProblem(dir) is { } gone) return gone;   // lo quitó mientras abría
            if (attempt == 2) return $"--install-check devolvió {code}";
            Log($"--install-check devolvió {code}; se reintenta (un antivirus puede cortar la primera vez que abre un programa nuevo)");
            Thread.Sleep(Layout.Test ? 300 : 5000);
        }
    }

    static int HealthWaitMs()
    {
#if PUENTE_TEST
        if (int.TryParse(Environment.GetEnvironmentVariable("PUENTE_TEST_HEALTH_MS"), out var t)) return t;
#endif
        return 120_000;
    }

    /// <summary>El primer archivo del paquete que no quedó en el disco como viene en el zip (lo quitó o vació un antivirus), o null.</summary>
    static string? Gone(string zip, string dir)
    {
        Thread.Sleep(Layout.Test ? 300 : 1500);   // el antivirus actúa un instante después de que se cierra el archivo
        var root = Path.GetFullPath(dir).TrimEnd('\\') + '\\';
        using var z = System.IO.Compression.ZipFile.OpenRead(zip);
        foreach (var e in z.Entries)
        {
            if (e.FullName.EndsWith('/') || e.FullName.EndsWith('\\')) continue;
            var rel = e.FullName.Replace('/', '\\');
            try
            {
                var fi = new FileInfo(Path.Combine(root, rel));
                if (!fi.Exists || fi.Length != e.Length) return rel;
                // abrirlo hace que el antivirus lo revise ya: si lo considera un virus, Windows no deja abrirlo (error 225)
                using var fs = new FileStream(fi.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                fs.ReadByte();
            }
            catch (Exception x) when (x is IOException or UnauthorizedAccessException) { Log($"antivirus: {rel}: {x.Message}"); return rel; }
        }
        return null;
    }

    /// <summary>Lo que se le dice al usuario cuando el antivirus quitó o bloqueó un archivo que llegó bien firmado.</summary>
    internal static InvalidOperationException Quarantined(string rel) =>
        new($"tu antivirus quitó o bloqueó {Path.GetFileName(rel)} al descomprimir Vigia. El paquete llegó entero y con la firma de Vigia. " + AvSteps);

    const string AvSteps = "Abre tu antivirus, restaura lo que puso en cuarentena o añade una excepción para la carpeta Vigia de Archivos de programa, y vuelve a intentarlo.";

    /// <summary>Por qué no arrancó la versión nueva, dicho para el usuario. <paramref name="bad"/> es lo que devolvió HealthCheck.</summary>
    internal static string NoArranco(string bad, bool fresh)
    {
        if (bad.StartsWith("acl: ")) return AclRazon(bad[5..]);
        if (bad.StartsWith("falta ")) return $"tu antivirus quitó {Path.GetFileName(bad[6..])} de Vigia justo después de instalarla. " + AvSteps;
        var m = Regex.Match(bad, @"^Windows no dejó abrir Vigia\.exe \(error (\d+)\)");
        if (m.Success)
            return AvError(int.Parse(m.Groups[1].Value)) ?? $"Windows no dejó abrir Vigia.exe (error {m.Groups[1].Value}). Suele ser el antivirus. " + AvSteps;
        if (bad == "no terminó la prueba")
            return "Vigia tardó más de 2 minutos en abrir por primera vez. Suele ser el antivirus revisándola. Espera un par de minutos y vuelve a intentarlo.";
        return fresh ? "la versión nueva no arrancó bien en este PC, así que no se instaló." : "la versión nueva no arrancó bien en este PC, así que se dejó la que tenías.";
    }

    /// <summary>Errores de Windows que significan «lo bloqueó el antivirus o una política», dichos para el usuario; null si no es uno de esos.</summary>
    internal static string? AvError(int code) => code switch
    {
        225 or 226 => "tu antivirus bloqueó un archivo de Vigia. " + AvSteps,                                     // ERROR_VIRUS_INFECTED / _DELETED
        4551 or 4556 or 1260 => "Windows bloqueó Vigia.exe (Control inteligente de aplicaciones o una directiva de este PC). Vigia aún no tiene firma de editor, así que esa protección no la deja abrir.",
        5 => "Windows no dejó abrir Vigia.exe (acceso denegado). Suele ser el antivirus. " + AvSteps,
        _ => null,
    };

    // ---------------------------------------------------------------- volver atrás, reparar, quitar

    static int RollbackFlow()
    {
        PrepareRoot();
        using var busy = Exclusive();
        var st = State.Load();
        Recover(st);
        if (st.Previous is not { } prev || !Directory.Exists(Layout.VersionDir(prev)))
        {
            if (Ui.Active) Ui.Choose("No hay versión anterior", "El instalador guarda la versión anterior cuando actualiza Vigia. Todavía no hay ninguna.", "Cerrar");
            return 1;
        }
        if (prev < st.MinAllowed)
        {
            if (Ui.Active) Ui.Choose("No se puede volver a esa versión", $"La {prev} tiene fallos de seguridad que ya se arreglaron. La mínima segura es la {st.MinAllowed}.", "Cerrar");
            Log($"vuelta atrás a {prev} rechazada: piso {st.MinAllowed}");
            return 2;
        }
        if (FilesProblem(Layout.VersionDir(prev)) is { } why)
        {
            if (Ui.Active) Ui.Choose("La versión anterior está dañada", "Sus archivos no son los que se instalaron, así que no se usa. Vigia sigue como estaba.", "Cerrar");
            Log($"vuelta atrás a {prev} rechazada: {why}");
            return 3;
        }
        var cur = st.Current;
        if (!Ask($"¿Volver a Vigia {prev}?", $"Ahora tienes la {cur}. Quedará guardada y podrás volver a ella.", "Volver")) return 0;
        Ui.Show($"Volviendo a Vigia {prev}", "Cerrando Vigia.", double.NaN);
        CloseVigia(null);
        Journal.Write("rollback", prev, cur, "activando");
        st.Previous = cur; st.Current = prev;
        st.Save();
        Activate(st, prev, migrated: null);
        st.Save();
        Journal.Clear();
        Log($"vuelta atrás {cur} -> {prev}");
        Ui.Show($"Listo: Vigia {prev}", $"La {cur} quedó guardada como anterior.", 1.0);
        if (Ui.Active) { LaunchVigia(); Thread.Sleep(2500); }
        return 0;
    }

    static int UninstallFlow()
    {
        // --yes: ya lo confirmaste en Vigia (Configuración › Desinstalar); no se pregunta dos veces
        if (!Yes && !(Purge
                ? Ask("¿Quitar Vigia y sus datos?", "Se borran también tus ajustes y las copias de seguridad de Vigia.", "Quitar")
                : Ask("¿Quitar Vigia de este PC?", "Tus ajustes y las copias de lo que cambió Vigia se quedan en " + Layout.UserData + ".", "Quitar"))) return 0;
        using var busy = Directory.Exists(Layout.Root) ? Exclusive() : null;
        Ui.Show("Quitando Vigia", "", double.NaN);
        if (!Layout.Test)
        {
            try { SecureStartup.Remove(); } // quitar la tarea debe funcionar aunque el .exe o la carpeta de ahora estén dañados
            catch (Exception e) { Log("inicio: desinstalación detenida; tarea no validada: " + e.Message); return 2; }
        }
        RemoveSensors();
        CloseVigia(null);
        if (!Layout.Test) RemovePawnIfOurs();
        foreach (var l in LinkPaths().Concat(OldAppLinkPaths()).Concat(SetupLinkPaths())) try { if (File.Exists(l)) File.Delete(l); } catch { }
        foreach (var l in LegacyLinkPaths()) try { if (File.Exists(l)) File.Delete(l); } catch { }
        try { UninstallHive().DeleteSubKeyTree(UninstallKeyPath, false); } catch { }
        try { using var run = RunKey(writable: true); if (run?.GetValue("Vigia") is string c && IsVigiaCommand(c)) run.DeleteValue("Vigia", false); } catch { }
        if (Layout.Test) RemoveLegacyTask();
        var st = State.Load();
        RetireLegacy(st);
        var me = Environment.ProcessPath!;
        // todo lo de Program Files menos este Puente (se borra solo al cerrar)
        foreach (var e in Directory.Exists(Layout.Root) ? Directory.EnumerateFileSystemEntries(Layout.Root).ToList() : [])
        {
            if (Layout.Same(e, me) || Path.GetFileName(e) == ".ocupado") continue;   // el candado se borra solo al cerrar
            if (Directory.Exists(e)) DeleteTree(e, quiet: true); else try { File.Delete(e); } catch { ScheduleDelete(e); }
        }
        if (Purge) PurgeData();
        Log(Purge ? "desinstalada, con sus datos" : "desinstalada");
        // el registro de la desinstalación se escribe al final y recrea su carpeta; cuando vive dentro de la
        // instalación (pruebas) se va con ella en el reinicio, para no dejar una carpeta con un archivo suelto
        if (Layout.Under(Layout.LogDir, Layout.Root))
        {
            foreach (var f in Directory.Exists(Layout.LogDir) ? Directory.EnumerateFiles(Layout.LogDir) : []) ScheduleDelete(f);
            ScheduleDelete(Layout.LogDir);
        }
        if (Layout.Under(me, Layout.Root))
        {
            // Un .exe en marcha no puede borrarse a sí mismo, y antes la carpeta se quedaba en Archivos de programa hasta
            // reiniciar. Ahora una copia de este Puente, en una carpeta temporal que solo pueden cambiar los
            // administradores, espera a que este se cierre y quita lo último (sin cmd ni PowerShell, que el antivirus
            // vigila). Si la copia no arranca, queda lo de los instaladores de Windows: se borra en el próximo reinicio.
            if (StartFinisher(me)) Ui.Show("Listo: Vigia quitada", "No quedó nada en Archivos de programa.", 1.0);
            else
            {
                Ui.Show("Listo: Vigia quitada", "Queda solo el instalador; Windows lo borra en el próximo reinicio.", 1.0);
                ScheduleDelete(me);
                if (!Layout.Same(Path.GetDirectoryName(me)!, Layout.Root)) ScheduleDelete(Path.GetDirectoryName(me)!);
                ScheduleDelete(Layout.Root);   // se aplica en orden: primero el archivo, luego la carpeta vacía
            }
        }
        else
        {
            // Lanzado desde fuera (Vigia-Setup.exe): se suelta el candado y se quita la carpeta, que ya quedó vacía.
            Ui.Show("Listo: Vigia quitada", "No quedó nada en Archivos de programa.", 1.0);
            busy?.Dispose();
            try { if (Directory.Exists(Layout.Root) && !Directory.EnumerateFileSystemEntries(Layout.Root).Any()) Directory.Delete(Layout.Root); } catch { }
        }
        if (Purge) PurgeLogs();   // lo último: después ya no se escribe en el registro (lo volvería a crear)
        if (Ui.Active) Thread.Sleep(2500);
        return 0;
    }

    /// <summary>
    /// %ProgramData%\Vigia: claves del sello de las copias, curvas de CPU y registros. Solo en la instalación de verdad
    /// (en pruebas el registro vive dentro de la carpeta de la prueba y se va con ella).
    /// </summary>
    static string? MachineData => Layout.Test ? null : Path.GetDirectoryName(Layout.LogDir);

    /// <summary>
    /// Lo que pide «Desinstalar» en Vigia: borra también los datos. %LOCALAPPDATA%\Vigia de este usuario (ajustes, copias,
    /// historial, la caché de la ventana) y %ProgramData%\Vigia menos los registros, que se escriben hasta el final.
    /// No toca Documentos\Vigia: ahí solo está lo que exportaste tú. Nada que cuelgue de un enlace se sigue.
    /// </summary>
    static void PurgeData()
    {
        var ud = Layout.UserData;
        if (Directory.Exists(ud))
        {
            if (LinkOnTheWay(ud)) Log($"no se borra {ud}: hay un enlace en el camino");
            else DeleteTree(ud, quiet: true);   // lo que siga en uso queda para el reinicio
        }
        PurgeTemp();
        if (MachineData is not { } md || !Directory.Exists(md)) return;
        if ((new DirectoryInfo(md).Attributes & FileAttributes.ReparsePoint) != 0) { Log($"no se borra {md}: es un enlace"); return; }
        foreach (var e in Directory.EnumerateFileSystemEntries(md).ToList())
        {
            if (Layout.Same(e, Layout.LogDir)) continue;
            if (Directory.Exists(e)) DeleteTree(e, quiet: true); else try { File.Delete(e); } catch { ScheduleDelete(e); }
        }
    }

    /// <summary>Lo que Vigia deja en la carpeta temporal (descargas del instalador, perfiles de prueba de WebView2, punteros…). Solo nombres que pone Vigia.</summary>
    static readonly string[] TempPrefixes = ["vigia-geo-probe", "vigia-msdl-probe", "vigia-ptr-", "vigia-tail-", "vigia-seal-", "vigia-drv-", "vigia-iso-", "vigia-lib-", "Vigia-Setup-"];

    static void PurgeTemp()
    {
        if (Layout.Test) return;   // en pruebas no se toca la carpeta temporal de verdad
        var me = Path.GetDirectoryName(Environment.ProcessPath ?? "") ?? "";
        try
        {
            foreach (var e in Directory.EnumerateFileSystemEntries(Path.GetTempPath()).ToList())
            {
                var n = Path.GetFileName(e);
                if (!TempPrefixes.Any(p => n.StartsWith(p, StringComparison.OrdinalIgnoreCase)) || Layout.Same(e, me)) continue;
                try
                {
                    if ((File.GetAttributes(e) & FileAttributes.ReparsePoint) != 0) continue;
                    if (Directory.Exists(e)) DeleteTree(e, quiet: true); else File.Delete(e);
                }
                catch { }
            }
        }
        catch { }
    }

    /// <summary>Los registros de Puente y la carpeta de %ProgramData%\Vigia. Sin escribir nada: ya no hay registro.</summary>
    static void PurgeLogs()
    {
        if (MachineData is not { } md || !Directory.Exists(md)) return;
        if ((new DirectoryInfo(md).Attributes & FileAttributes.ReparsePoint) != 0) return;
        try { DeleteTree(md, quiet: false); } catch { }   // lo que siga abierto lo intenta otra vez la copia que termina
    }

    /// <summary>Carpeta para la copia que termina de quitar: %SystemRoot%\Temp (en pruebas, el %TEMP% de las pruebas).</summary>
    static string FinisherBase => Layout.Test ? Path.GetTempPath()
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Temp");

    /// <summary>
    /// Copia este Puente a una carpeta nueva fuera de Archivos de programa y la arranca para que quite la carpeta en
    /// cuanto este proceso se cierre. La carpeta nace ya con permisos solo de administradores (no se le ponen después):
    /// así nadie sin permisos puede cambiar la copia ni dejarle una DLL al lado antes de que arranque con permisos.
    /// </summary>
    static bool StartFinisher(string me)
    {
        try
        {
            var name = (Layout.Test ? "vigia-test-" : "Vigia-quitar-") + Convert.ToHexString(RandomNumberGenerator.GetBytes(4)).ToLowerInvariant();
            var dir = new DirectoryInfo(Path.Combine(FinisherBase, name));
            if (dir.Exists) return false;
            if (Layout.Test) dir.Create(); else System.IO.FileSystemAclExtensions.Create(dir, Acl.ProtectedSecurity());
            var copy = Path.Combine(dir.FullName, Layout.SetupName);
            File.Copy(me, copy);
            var psi = new ProcessStartInfo(copy) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = dir.FullName };
            foreach (var a in new[] { "--finish-uninstall", Environment.ProcessId.ToString(), "--quiet" }) psi.ArgumentList.Add(a);
            if (Purge) psi.ArgumentList.Add("--purge");
            using var p = Process.Start(psi);
            if (p is null) return false;
            Log("quitar: lo último lo quita la copia de " + dir.FullName);
            return true;
        }
        catch (Exception e) { Log("quitar: no arrancó la copia temporal: " + e.Message); return false; }
    }

    /// <summary>
    /// Lo hace la copia temporal: espera a que el Puente de Archivos de programa se cierre y borra la carpeta de Vigia
    /// (solo Layout.Root, nunca una ruta que llegue por argumento). La copia se borra sola al reiniciar, fuera de
    /// Archivos de programa. 0 si no quedó nada.
    /// </summary>
    static int FinishUninstall(string[] a)
    {
        if (!Native.IsAdmin && !Layout.Test) return 1;
        var me = Environment.ProcessPath!;
        var root = Layout.Root;
        if (Layout.Under(me, root)) return 1;   // solo la copia de fuera
        if (a.Length > 1 && int.TryParse(a[1], out var pid))
            try { using var p = Process.GetProcessById(pid); p.WaitForExit(60_000); } catch { }   // ya cerrado: sigue
        var gone = false;
        for (var i = 0; i < 40 && !gone; i++)
        {
            try { gone = DeleteTree(root, quiet: false) && !Directory.Exists(root); } catch { }
            if (!gone) Thread.Sleep(500);
        }
        if (!gone)
        {
            DeleteTree(root, quiet: true);   // lo que siga en uso queda para el reinicio, como antes
            ScheduleDelete(root);
        }
        // en pruebas el registro va dentro de la carpeta: escribirlo ahora la volvería a crear
        if (Purge) PurgeLogs();   // con los datos: el registro también se va, así que no se escribe
        else if (!Layout.Test) Log(gone ? "quitar: no quedó nada en Archivos de programa" : "quitar: algo seguía en uso; Windows lo borra al reiniciar");
        ScheduleDelete(me);
        ScheduleDelete(Path.GetDirectoryName(me)!);
        return gone ? 0 : 1;
    }

    // ---------------------------------------------------------------- instalación vieja (%LOCALAPPDATA%\Programs)

    static Version? LegacyVersion() => FileVersion(Path.Combine(Layout.LegacyApp, "Vigia.exe")) is { } v ? v
        : Directory.Exists(Layout.LegacyHome) ? new Version(0, 0, 0) : null;

    /// <summary>¿Alguna carpeta desde %LOCALAPPDATA% hasta esta es un enlace? Entonces no se borra nada ahí.</summary>
    static bool LinkOnTheWay(string dir)
    {
        for (var d = new DirectoryInfo(dir); d is not null; d = d.Parent)
        {
            if (d.Exists && (d.Attributes & FileAttributes.ReparsePoint) != 0) return true;
            if (Layout.Same(d.FullName, Layout.UserLocal)) return false;
        }
        return true;   // no cuelga de %LOCALAPPDATA%: no es la carpeta vieja de verdad
    }

    /// <summary>
    /// Quita la instalación vieja: tarea de inicio elevada, accesos, entrada en Apps y carpetas. Las carpetas solo si
    /// nadie las tiene abiertas; si no, quedan anotadas y se borran la próxima vez. Nunca toca %LOCALAPPDATA%\Vigia.
    /// </summary>
    static void RetireLegacy(State st)
    {
        if (Layout.Test) RemoveLegacyTask(); // production migration/removal already validated and handled the task
        foreach (var l in LegacyLinkPaths()) try { if (File.Exists(l)) File.Delete(l); } catch { }
        try { LegacyUninstallHive()?.DeleteSubKeyTree(UninstallKeyPath, false); } catch { }
        var me = Environment.ProcessPath!;
        foreach (var d in Layout.LegacyDirs)
        {
            if (!Directory.Exists(d)) { st.PendingDelete.RemoveAll(p => Layout.Same(p, d)); continue; }
            if (LinkOnTheWay(d)) { Log($"no se borra {d}: hay un enlace en el camino"); continue; }
            var busy = Layout.Under(me, d) || Native.Lockers(d).Count > 0;
            if (!busy && DeleteTree(d, quiet: true)) st.PendingDelete.RemoveAll(p => Layout.Same(p, d));
            else if (!st.PendingDelete.Any(p => Layout.Same(p, d))) st.PendingDelete.Add(d);
        }
    }

    static void CleanPending(State st)
    {
        var oldPuente = Path.Combine(Layout.Root, "Vigia-Setup.old.exe");
        var parked = Path.Combine(Layout.Root, "Puente.old.exe");   // el Puente.exe de antes de 2.0.11, apartado (RetireOldName)
        if (File.Exists(parked) && !Layout.Same(Environment.ProcessPath!, parked)) try { File.Delete(parked); } catch { }
        if (st.PendingDelete.Count == 0 && !File.Exists(oldPuente)) return;
        if (File.Exists(oldPuente) && !File.Exists(Layout.PuenteExe))
        {
            // se cortó entre apartar el Puente viejo y poner el nuevo: vuelve el viejo
            try { File.Move(oldPuente, Layout.PuenteExe); Log("Puente: se cortó al cambiarlo; vuelve el que había"); } catch (Exception e) { Log("Puente apartado: " + e.Message); }
        }
        try { File.Delete(oldPuente); } catch { }
        if (st.PendingDelete.Count > 0) { RetireLegacy(st); st.Save(); }
    }

    /// <summary>Deja la versión activa y la anterior; las demás se borran si nadie las usa.</summary>
    static void CleanOldVersions(State st)
    {
        if (!Directory.Exists(Layout.Versions)) return;
        foreach (var d in Directory.EnumerateDirectories(Layout.Versions))
        {
            var name = Path.GetFileName(d);
            if (Version.TryParse(name, out var v) && (Norm(v) == st.Current || Norm(v) == st.Previous)) continue;
            if (Native.Lockers(d).Count > 0) continue;
            DeleteTree(d, quiet: true);
        }
    }

    // ---------------------------------------------------------------- inicio con Windows

    const string LegacyTask = @"\Vigia\Iniciar Vigia";
    static string TestTaskFile => Path.Combine(Layout.UserLocal, "_tarea-vieja.xml");

    static RegistryKey? RunKey(bool writable)
    {
        if (Layout.Test) return Registry.CurrentUser.CreateSubKey($@"Software\Vigia-test\{Path.GetFileName(Layout.Root)}\Run", writable);
        var sid = Native.ShellUser()?.Value;
        const string run = @"Software\Microsoft\Windows\CurrentVersion\Run";
        return sid is null ? Registry.CurrentUser.OpenSubKey(run, writable) : Registry.Users.OpenSubKey($@"{sid}\{run}", writable);
    }

    /// <summary>¿Es el comando de un Vigia.exe de Vigia (nuevo o viejo)? Así nunca se toca la entrada de otro programa.</summary>
    static bool IsVigiaCommand(string cmd)
    {
        var m = Regex.Match(cmd, "^\"([^\"]+)\"");
        var exe = m.Success ? m.Groups[1].Value : cmd.Split(' ')[0];
        if (!Path.GetFileName(exe).Equals("Vigia.exe", StringComparison.OrdinalIgnoreCase)) return false;
        try { return Layout.Under(exe, Layout.Root) || Layout.Under(exe, Layout.LegacyApp); } catch { return false; }
    }

    /// <summary>
    /// El inicio vuelve a ser una entrada de Run de tu usuario, sin permisos: si tenías la tarea vieja activa
    /// (la que abría Vigia como administrador) o una entrada de Run de Vigia, queda una entrada apuntando a la versión
    /// nueva. La tarea vieja se borra solo si es la de Vigia (nombre y programa).
    /// </summary>
    static void AutoStartMigrate(string exe)
    {
        if (!Layout.Test) { SecureStartup.Migrate(exe); return; }
        // Historical fixture compatibility only. New policy is exercised by tools/admin-startup-tests.
        var wanted = LegacyTaskEnabled();
        RemoveLegacyTask();
        using var run = RunKey(writable: true);
        if (run is null) return;
        if (run.GetValue("Vigia") is string c && IsVigiaCommand(c)) wanted = true;
        if (wanted) run.SetValue("Vigia", $"\"{exe}\" --tray");
    }

    static string? LegacyTaskXml()
    {
        // las pruebas no tocan el Programador de tareas del PC: la «tarea» es un XML exportado en su carpeta temporal
        if (Layout.Test) return File.Exists(TestTaskFile) ? File.ReadAllText(TestTaskFile) : null;
        // Primero el archivo de la tarea (UTF-16 con BOM; Puente corre con permisos y puede leerlo). «schtasks /xml» por
        // tubería no sale en UTF-16 sino en la página de códigos de la consola: leído como Unicode era basura, la tarea
        // vieja no se reconocía y se quedaba (con privilegios máximos y apuntando a la carpeta vieja ya borrada).
        try
        {
            var f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "Tasks", "Vigia", "Iniciar Vigia");
            if (File.Exists(f)) return File.ReadAllText(f);
        }
        catch { }
        // Sin «schtasks /query» de respaldo: si el archivo no está, la tarea no existe, y no se lanza schtasks en cada instalación.
        return null;
    }

    /// <summary>Salida de una herramienta de Windows: UTF-16 si lo parece (BOM o ceros), si no bytes de consola.</summary>
    internal static string DecodeToolOutput(byte[] b) =>
        b.Length >= 2 && ((b[0] == 0xFF && b[1] == 0xFE) || b[1] == 0) ? Encoding.Unicode.GetString(b).TrimStart('\uFEFF') : Encoding.Latin1.GetString(b);

    static string? TaskExe(string xml) => Regex.Match(xml, @"<Command>\s*""?([^""<]+?)""?\s*</Command>") is { Success: true } m ? Environment.ExpandEnvironmentVariables(m.Groups[1].Value) : null;

    static bool LegacyTaskEnabled() => LegacyTaskXml() is { } x && TaskExe(x) is { } e && IsVigiaCommand($"\"{e}\"")
        && !Regex.IsMatch(x, @"<Enabled>\s*false\s*</Enabled>", RegexOptions.IgnoreCase);

    static void RemoveLegacyTask()
    {
        if (LegacyTaskXml() is not { } x || TaskExe(x) is not { } e || !IsVigiaCommand($"\"{e}\"")) return;   // solo la de Vigia
        if (Layout.Test) { File.Delete(TestTaskFile); Log("tarea de inicio vieja quitada (" + e + ")"); return; }
        if (CurrentExe() is { } current)
        {
            using var store = StartupStore.Open(current);
            store.DeleteLegacy(); // schema, interactive owner and exact known old installation path
        }
    }

    // ---------------------------------------------------------------- accesos y Apps

    static string CommonPrograms => Layout.Test ? Path.Combine(Layout.Root, "_accesos", "Inicio") : Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms);
    static string CommonDesktop => Layout.Test ? Path.Combine(Layout.Root, "_accesos", "Escritorio") : Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);

    static IEnumerable<string> LinkPaths() =>
    [
        Path.Combine(CommonDesktop, "Vigia.lnk"),
        Path.Combine(CommonPrograms, "Vigia.lnk"),
        Path.Combine(CommonPrograms, L.T("Instalador de Vigia") + ".lnk"),
    ];

    /// <summary>El acceso del instalador en Inicio con cualquier nombre que tuvo: el de antes de 2.0.11, el de cada
    /// idioma y el de cuando la app se llamó «VigiaPC» (0.21.20–0.21.22), que si no se queda suelto en el menú Inicio.</summary>
    static IEnumerable<string> SetupLinkPaths() =>
        new[] { "Puente (actualizar Vigia)", "Instalador de Vigia", "Vigia Installer", "Instalador do Vigia", "Installateur de Vigia", "Vigia-Installer",
                "Instalador de VigiaPC", "VigiaPC Installer", "Instalador do VigiaPC", "Installateur de VigiaPC", "VigiaPC-Installer" }
            .Select(n => Path.Combine(CommonPrograms, n + ".lnk"));

    /// <summary>El acceso de la app con los nombres que tuvo antes: «VigiaPC» (0.21.20–0.21.22) y con tilde (hasta 0.21.3),
    /// en Escritorio e Inicio de todos. Nunca el nombre de ahora: si se repite, el instalador borra el acceso que acaba de crear.</summary>
    static IEnumerable<string> OldAppLinkPaths() =>
        new[] { "VigiaPC", "Vigía" }.SelectMany(n => new[] { Path.Combine(CommonDesktop, n + ".lnk"), Path.Combine(CommonPrograms, n + ".lnk") });

    /// <summary>Los accesos que creaba la instalación vieja en el Escritorio e Inicio de tu usuario.</summary>
    static IEnumerable<string> LegacyLinkPaths()
    {
        if (Layout.Test) return [Path.Combine(Layout.UserLocal, "_accesos-viejos", "Vigia.lnk"), Path.Combine(Layout.UserLocal, "_accesos-viejos", "Puente (actualizar Vigia).lnk")];
        var desk = Native.ShellFolder(Native.FolderDesktop) ?? Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        var progs = Native.ShellFolder(Native.FolderPrograms) ?? Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        return [Path.Combine(desk, "Vigia.lnk"), Path.Combine(progs, "Vigia.lnk"), Path.Combine(progs, "Puente (actualizar Vigia).lnk")];
    }

    /// <summary>Accesos para todos en Escritorio e Inicio, con la API de accesos directos de Windows (Native.WriteShortcut).
    /// Antes se hacía con PowerShell oculto y «-EncodedCommand»: funcionaba, pero un instalador sin firma que lanza
    /// PowerShell oculto con el guion codificado es un patrón que los antivirus vigilan (sospecha principal de la alerta
    /// Behavior:Win32/Persistence.A!ml sobre Puente.exe del 1-nov-2026; Microsoft no publica el motivo exacto).</summary>
    static void Shortcuts(string exe)
    {
        var dir = Path.GetDirectoryName(exe)!;
        var puente = Layout.PuenteExe;
        var l = LinkPaths().ToArray();
        Directory.CreateDirectory(Path.GetDirectoryName(l[0])!);
        Directory.CreateDirectory(Path.GetDirectoryName(l[1])!);
        foreach (var link in new[] { l[0], l[1] })
            if (Native.WriteShortcut(link, exe, dir, exe, "Vigia") is { } err) Log($"acceso {Path.GetFileName(link)}: {err}");
        // el de la app con un nombre anterior se quita solo si el de ahora quedó escrito en su misma carpeta:
        // nunca se deja al usuario sin acceso, y nunca se borra el que acabamos de crear
        foreach (var old in OldAppLinkPaths())
        {
            var now = Path.Combine(Path.GetDirectoryName(old)!, Path.GetFileName(l[0]));
            if (Layout.Same(old, now) || !File.Exists(now)) continue;
            try { if (File.Exists(old)) File.Delete(old); } catch { }
        }
        // el de antes de 2.0.11 («Puente (actualizar Vigia)») o el de otro idioma se cambia por el de ahora
        foreach (var other in SetupLinkPaths()) if (!Layout.Same(other, l[2])) try { if (File.Exists(other)) File.Delete(other); } catch { }
        if (File.Exists(puente) && Native.WriteShortcut(l[2], puente, Layout.Root, puente, L.T("Instalar o actualizar Vigia")) is { } e2)
            Log($"acceso {Path.GetFileName(l[2])}: {e2}");
    }

    const string UninstallKeyPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\Vigia";

    static RegistryKey UninstallHive() => Layout.Test ? Registry.CurrentUser.CreateSubKey($@"Software\Vigia-test\{Path.GetFileName(Layout.Root)}") : Registry.LocalMachine;

    static RegistryKey? LegacyUninstallHive()
    {
        if (Layout.Test) return Registry.CurrentUser.CreateSubKey($@"Software\Vigia-test\{Path.GetFileName(Layout.Root)}\viejo");
        var sid = Native.ShellUser()?.Value;
        return sid is null ? Registry.CurrentUser : Registry.Users.OpenSubKey(sid, writable: true);
    }

    /// <summary>Configuración › Apps (para todo el PC) y se quita desde ahí con Puente.</summary>
    static void RegisterApp(string exe, Version v)
    {
        using var k = UninstallHive().CreateSubKey(UninstallKeyPath);
        var size = new DirectoryInfo(Path.GetDirectoryName(exe)!).EnumerateFiles("*", SearchOption.AllDirectories).Sum(f => f.Length) / 1024;
        k.SetValue("DisplayName", "Vigia");
        k.SetValue("DisplayVersion", v.ToString(3));
        k.SetValue("Publisher", "Vigia");
        k.SetValue("DisplayIcon", exe + ",0");
        k.SetValue("InstallLocation", Layout.Root);
        k.SetValue("UninstallString", $"\"{Layout.PuenteExe}\" --uninstall");
        k.SetValue("QuietUninstallString", $"\"{Layout.PuenteExe}\" --uninstall --quiet --yes");
        k.SetValue("URLInfoAbout", "https://github.com/JcperezDev/vigia");
        k.SetValue("EstimatedSize", (int)Math.Min(size, int.MaxValue), RegistryValueKind.DWord);
        k.SetValue("NoModify", 1, RegistryValueKind.DWord);
        k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
    }

    // ---------------------------------------------------------------- abrir y cerrar Vigia

    static string? CurrentExe() => State.Load().Current is { } v && Path.Combine(Layout.VersionDir(v), "Vigia.exe") is var e && File.Exists(e) ? e : null;

    /// <summary>La app pública hereda el permiso ya autorizado, solo en la misma sesión/cuenta del escritorio.</summary>
    static void LaunchVigia()
    {
        if (CurrentExe() is not { } exe || Layout.Test) return;
        using var me = System.Security.Principal.WindowsIdentity.GetCurrent();
        if (TaskSchedulerNative.InteractiveOwner() != me.User?.Value || !StartupPolicy.PathAllowed(exe, Path.GetDirectoryName(Layout.Root)!)
            || StartupPolicy.ProtectionProblem(Layout.Root) is not null || FilesProblem(Path.GetDirectoryName(exe)!) is not null)
        { Log("inicio: no se abre Vigia fuera de una instalación protegida o en otra cuenta/sesión"); return; }
        if (Native.IsAdmin) StartSensors();
        Process.Start(new ProcessStartInfo(exe) { UseShellExecute = !Native.IsAdmin, WorkingDirectory = Path.GetDirectoryName(exe)! })?.Dispose();
    }

    /// <summary>Para el servicio de sensores y cierra Vigia. false si el servicio no se paró (sus archivos siguen en uso).</summary>
    static bool CloseVigia(int? waitPid)
    {
        var sensorsStopped = StopSensors();   // el servicio corre desde la carpeta de la versión: suelta sus archivos antes de tocarlos
        if (waitPid is int pid)
        {
            try { using var p = Process.GetProcessById(pid); Ui.Show("Esperando a que se cierre Vigia", "", double.NaN); p.WaitForExit(30_000); }
            catch (ArgumentException) { }
        }
        foreach (var p in Process.GetProcessesByName("Vigia"))
        {
            using (p)
            {
                string? path = null;
                try { path = p.MainModule?.FileName; } catch { }
                if (path is null || !(Layout.Under(path, Layout.Root) || Layout.Under(path, Layout.LegacyApp))) continue;
                if (p.SessionId == 0) continue;   // el servicio de sensores (sesión 0) lo para Windows, no se mata
                Ui.Show("Cerrando Vigia", "", double.NaN);
                try { p.CloseMainWindow(); if (!p.WaitForExit(10_000)) { p.Kill(); p.WaitForExit(5_000); } } catch { }
            }
        }
        return sensorsStopped;
    }

    // ---------------------------------------------------------------- piezas

    /// <summary>Borra una carpeta sin seguir enlaces (un enlace se quita, no lo que apunta). false si quedó algo.</summary>
    static bool DeleteTree(string dir, bool quiet = false)
    {
        try
        {
            var di = new DirectoryInfo(dir);
            if (!di.Exists) return true;
            if ((di.Attributes & FileAttributes.ReparsePoint) != 0) { di.Delete(false); return true; }
            foreach (var sub in di.EnumerateDirectories())
            {
                if ((sub.Attributes & FileAttributes.ReparsePoint) != 0) sub.Delete(false);
                else DeleteTree(sub.FullName, quiet: true);
            }
            foreach (var f in di.EnumerateFiles())
            {
                try { f.Attributes = FileAttributes.Normal; f.Delete(); }
                catch (Exception) when (quiet) { ScheduleDelete(f.FullName); }
            }
            di.Delete(false);
            return true;
        }
        catch (Exception e) when (quiet)
        {
            Log($"no se pudo borrar {dir}: {e.Message}");
            // Lo que sigue en uso se borra al reiniciar; la carpeta también (Windows solo la quita si ya quedó vacía,
            // y va después de su contenido). Sin esto quedaban versiones\<v>\ vacías en Archivos de programa y la
            // siguiente instalación paraba con «no es de Puente».
            if (Directory.Exists(dir)) ScheduleDelete(dir);
            return false;
        }
    }

    [System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    static extern bool MoveFileEx(string from, string? to, int flags);
    /// <summary>Un archivo en uso se borra al reiniciar (lo hace Windows, no se reinicia nada ahora).</summary>
    static void ScheduleDelete(string path)
    {
        // una vez basta: los reintentos (y la copia que termina de quitar) lo volvían a anotar cada vez
        var full = Path.GetFullPath(path);
        if (PendingDeletes().Any(p => string.Equals(Path.GetFullPath(p), full, StringComparison.OrdinalIgnoreCase))) return;
        if (!Layout.Test) { MoveFileEx(path, null, 4 /*MOVEFILE_DELAY_UNTIL_REBOOT*/); return; }
        // en pruebas, lo mismo que haría Windows pero en HKCU\Software\Vigia-test\<carpeta> (las pruebas lo leen)
        try
        {
            using var k = PendingKey(writable: true);
            if (k is null || ReadPending(k) is not { } list) return;
            WritePending(k, [.. list, @"\??\" + Path.GetFullPath(path), ""]);
        }
        catch { }
    }

    // ---------------------------------------------------------------- borrados pendientes de reinicio
    // Windows guarda en PendingFileRenameOperations (REG_MULTI_SZ) pares origen/destino; destino vacío = borrar.
    // Se lee y escribe en bruto: .NET no deja ver las cadenas vacías del medio, y son justo las de borrar.

    const string PendingName = "PendingFileRenameOperations";
    static RegistryKey? PendingKey(bool writable) => Layout.Test
        ? Registry.CurrentUser.CreateSubKey($@"Software\Vigia-test\{Path.GetFileName(Layout.Root)}", writable)
        : Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Control\Session Manager", writable);

    [System.Runtime.InteropServices.DllImport("advapi32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int RegQueryValueExW(Microsoft.Win32.SafeHandles.SafeRegistryHandle key, string name, IntPtr reserved, out uint type, byte[]? data, ref uint size);
    [System.Runtime.InteropServices.DllImport("advapi32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int RegSetValueExW(Microsoft.Win32.SafeHandles.SafeRegistryHandle key, string name, int reserved, uint type, byte[] data, uint size);
    [System.Runtime.InteropServices.DllImport("advapi32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int RegDeleteValueW(Microsoft.Win32.SafeHandles.SafeRegistryHandle key, string name);

    /// <summary>Los pares del valor; vacío si no existe; null si no se pudo leer o no cuadra (entonces no se toca).</summary>
    static string[]? ReadPending(RegistryKey k)
    {
        uint size = 0;
        var rc = RegQueryValueExW(k.Handle, PendingName, IntPtr.Zero, out var type, null, ref size);
        if (rc == 2) return [];                       // no hay nada pendiente
        if (rc != 0 && rc != 234 || type != 7) return null;
        var data = new byte[size];
        if (RegQueryValueExW(k.Handle, PendingName, IntPtr.Zero, out type, data, ref size) != 0 || type != 7) return null;
        return ParsePending(data, (int)size);
    }

    internal static string[]? ParsePending(byte[] data, int size)
    {
        if (size % 2 != 0) return null;
        var s = Encoding.Unicode.GetString(data, 0, size);
        if (s.Length == 0) return [];
        if (s.EndsWith('\0')) s = s[..^1];           // el cero que cierra la lista
        var parts = s.Split('\0');
        if (parts[^1].Length == 0) parts = parts[..^1];   // el cero que cierra la última cadena
        return parts.Length % 2 == 0 ? parts : null;   // siempre van de dos en dos; si no, no se entiende y no se toca
    }

    static void WritePending(RegistryKey k, string[] parts)
    {
        if (parts.Length == 0) { RegDeleteValueW(k.Handle, PendingName); return; }
        var bytes = Encoding.Unicode.GetBytes(string.Concat(parts.Select(x => x + "\0")) + "\0");
        var rc = RegSetValueExW(k.Handle, PendingName, 0, 7 /*REG_MULTI_SZ*/, bytes, (uint)bytes.Length);
        if (rc != 0) throw new Win32Exception(rc);
    }

    /// <summary>
    /// Quita de la lista de Windows solo los borrados de esta carpeta (los que dejó un «quitar» viejo). Los
    /// renombrados y lo de otros programas se quedan como estaban.
    /// </summary>
    static void CancelPendingDeletes(string root)
    {
        try
        {
            using var k = PendingKey(writable: true);
            if (k is null || ReadPending(k) is not { } list || list.Length == 0) return;
            var keep = new List<string>(); int gone = 0;
            for (int i = 0; i < list.Length; i += 2)
            {
                var src = list[i].StartsWith(@"\??\", StringComparison.Ordinal) ? list[i][4..] : list[i];
                bool ours = list[i + 1].Length == 0 && src.Length > 2 && Path.IsPathFullyQualified(src) &&
                    (Layout.Same(src, root) || Layout.Under(src, root));
                if (ours) gone++; else { keep.Add(list[i]); keep.Add(list[i + 1]); }
            }
            if (gone == 0) return;
            WritePending(k, keep.ToArray());
            Log($"cancelados {gone} borrados pendientes de reinicio en {root} (de un quitar anterior)");
        }
        catch (Exception e) when (e is Win32Exception or UnauthorizedAccessException or IOException or System.Security.SecurityException or ArgumentException)
        { Log("borrados pendientes: " + e.Message); }
    }

#if PUENTE_TEST
    static int TestPending(string[] a)
    {
        using var k = PendingKey(writable: true) ?? throw new InvalidOperationException("sin clave de pruebas");
        var list = ReadPending(k) ?? throw new InvalidDataException("lista de borrados ilegible");
        if (a.Length > 1) WritePending(k, [.. list, @"\??\" + a[1], a.Length > 2 ? a[2] : ""]);
        else foreach (var x in list) Console.WriteLine("[" + x + "]");
        return 0;
    }
#endif

    /// <summary>
    /// ¿Lo que hay es solo lo que deja un «quitar» nuestro? Puente.exe (nuestro) y su candado, como hasta Puente 2.0.9,
    /// y versiones\&lt;v&gt;\… cuando un archivo seguía en uso: carpetas vacías (ya se reinició) o archivos que Windows
    /// tiene anotados para borrar al reiniciar. Un archivo que nadie mandó borrar, otro nombre o un enlace: no es resto.
    /// </summary>
    static bool OldUninstallLeftover(string root)
    {
        var entries = Directory.EnumerateFileSystemEntries(root).ToList();
        entries.RemoveAll(e => Layout.Same(e, Layout.LogDir));   // en pruebas el registro va dentro de la carpeta
        if (entries.Count == 0) return false;
        var pending = PendingUnder(root);
        foreach (var e in entries)
        {
            var name = Path.GetFileName(e);
            if ((File.GetAttributes(e) & FileAttributes.ReparsePoint) != 0) return false;
            if (File.Exists(e))
            {
                if (name == ".ocupado") continue;
                if ((name == "Puente.exe" || name == Layout.SetupName) && OurPuente(e)) continue;
                if (pending.Contains(Path.GetFullPath(e))) continue;
                return false;
            }
            if (name != "versiones" || !OnlyLeftovers(e, pending, versionNames: true)) return false;
        }
        return true;
    }

    static bool OurPuente(string file)
    {
        try { return FileVersionInfo.GetVersionInfo(file).ProductName is "Instalador de Vigia" or "Instalador de Vigia" or "Puente (instalador de Vigia)" or "Puente (instalador de Vigía)"; }
        catch { return false; }
    }

    static readonly Regex VersionDirName = new(@"^\d+(\.\d+){1,3}(\.(preparando|apartada))?$", RegexOptions.CultureInvariant);

    /// <summary>¿En esta carpeta solo hay subcarpetas (sin enlaces) y archivos que Windows borrará al reiniciar?</summary>
    static bool OnlyLeftovers(string dir, HashSet<string> pending, bool versionNames)
    {
        var di = new DirectoryInfo(dir);
        if ((di.Attributes & FileAttributes.ReparsePoint) != 0) return false;
        foreach (var f in di.EnumerateFiles())
            if ((f.Attributes & FileAttributes.ReparsePoint) != 0 || !pending.Contains(f.FullName)) return false;
        foreach (var sub in di.EnumerateDirectories())
            if (versionNames && !VersionDirName.IsMatch(sub.Name) || !OnlyLeftovers(sub.FullName, pending, versionNames: false)) return false;
        return true;
    }

    /// <summary>Rutas dentro de <paramref name="root"/> que Windows tiene anotadas para borrar al reiniciar.</summary>
    static HashSet<string> PendingUnder(string root)
    {
        var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in PendingDeletes())
            if (Layout.Under(p, root)) set.Add(Path.GetFullPath(p));
        return set;
    }

    /// <summary>Lo que Windows borrará al reiniciar (solo borrados: destino vacío). Vacío si no se puede leer.</summary>
    static List<string> PendingDeletes()
    {
        var r = new List<string>();
        try
        {
            using var k = PendingKey(writable: false);
            if (k is null || ReadPending(k) is not { } list) return r;
            for (int i = 0; i + 1 < list.Length; i += 2)
            {
                var src = list[i].StartsWith(@"\??\", StringComparison.Ordinal) ? list[i][4..] : list[i];
                if (list[i + 1].Length == 0 && src.Length > 2 && Path.IsPathFullyQualified(src)) r.Add(src);
            }
        }
        catch (Exception e) when (e is Win32Exception or UnauthorizedAccessException or IOException or System.Security.SecurityException or ArgumentException) { }
        return r;
    }

    /// <summary>Mover una carpeta falla si un archivo sigue abierto un instante después de cerrar Vigia: se reintenta.</summary>
    static void MoveDir(string from, string to)
    {
        for (var i = 0; ; i++)
        {
            try { Directory.Move(from, to); return; }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException && i < 60)
            {
                if (i == 0) Log($"mover {Path.GetFileName(from)}: en uso ({e.GetType().Name}); se reintenta hasta 30 s (un antivirus puede estar revisando los archivos nuevos)");
                Thread.Sleep(500);
            }
        }
    }

    // ---------------------------------------------------------------- permisos de administrador bajo demanda

    /// <summary>
    /// Puente abre sin permisos. Si lo que se pidió los necesita, se vuelve a abrir con UAC (una vez). Mientras tanto
    /// tiene su propio .exe abierto sin dejar que nadie lo cambie o lo renombre, para que el que suba sea este mismo.
    /// null = ya tiene permisos y sigue; un número = código de salida del Puente con permisos.
    /// </summary>
    /// <summary>true si este proceso va a pedir el UAC y quedarse esperando: entonces no abre su propia ventana.</summary>
    internal static bool WillElevate(string[] args) => NeedsElevation(Native.IsAdmin, Layout.Test, args);
    internal static bool NeedsElevation(bool admin, bool test, string[] args) => !admin && !test && !args.Contains("--elevated");

    static int? Elevate()
    {
        if (Native.IsAdmin || Layout.Test) return null;   // las pruebas nunca piden UAC
        if (_args.Contains("--elevated"))
        {
            if (!_quiet && !Ui.Active) Ui.Start();
            throw new InvalidOperationException("Windows no dio permisos de administrador.");
        }
        var me = Environment.ProcessPath!;
        // Fuera de la carpeta protegida (p. ej. Descargas) se deja el .exe abierto sin permitir cambiarlo ni renombrarlo
        // mientras sube con UAC. Dentro no hace falta (tu usuario no lo puede cambiar) y estorbaría: el Puente con
        // permisos tiene que poder renombrarse para actualizarse.
        using var hold = Layout.Under(me, Layout.Root) ? null : new FileStream(me, FileMode.Open, FileAccess.Read, FileShare.Read);
        var args = string.Join(' ', _args.Append("--elevated").Select(QuoteArg));
        try
        {
            // El Puente con permisos puede cambiar este mismo .exe (cuando Puente se actualiza). Después, este proceso ya no
            // puede leer de su .exe el código que aún no había cargado: se cerraba de golpe al soltar el proceso hijo
            // (System.Collections.NonGeneric) o al mirar el error (System.Net.Http). Por eso se carga antes lo que hará falta
            // y, al terminar el hijo, se sale con su código sin ejecutar nada más.
            Preload("System.Collections.NonGeneric", "System.Net.Http", "System.ComponentModel.Primitives");
            var p = Process.Start(new ProcessStartInfo(me, args) { UseShellExecute = true, Verb = "runas", WorkingDirectory = Path.GetDirectoryName(me)! });
            if (p is null) return 1;
            p.WaitForExit();
            var code = p.ExitCode;
            hold?.Dispose();
            Environment.Exit(code);
            return code;
        }
        catch (Win32Exception e) when (e.NativeErrorCode == 1223)
        {
            // la ventana no se abrió antes del UAC: se abre solo para decir que no se cambió nada
            if (!_quiet && !Ui.Active) Ui.Start();
            if (Ui.Active) Ui.Choose("No se dio permiso", "Para instalar o cambiar Vigia hace falta el permiso de administrador. No cambié nada.", "Cerrar");
            return 1223;
        }
    }

    static void Preload(params string[] names)
    {
        foreach (var n in names)
            try { System.Reflection.Assembly.Load(n); } catch { }   // si no está en el paquete, no hacía falta
    }

    static string QuoteArg(string a) => a.Length > 0 && !a.Any(c => c is ' ' or '\t' or '"') ? a : "\"" + a.Replace("\\\"", "\\\\\"").Replace("\"", "\\\"") + "\"";

    static string? ArgAfter(string flag)
    {
        var i = Array.IndexOf(_args, flag);
        return i >= 0 && i + 1 < _args.Length ? _args[i + 1] : null;
    }

    // ---------------------------------------------------------------- clave de firma protegida

    /// <summary>
    /// Guarda la clave de firma cifrada con DPAPI de tu cuenta de Windows (solo tu cuenta, en este PC, la puede abrir).
    /// No borra ni cambia el .pem original: eso lo decides tú.
    /// </summary>
    static int ProtectKey(string pem, string outFile)
    {
        if (File.Exists(outFile)) { Console.Error.WriteLine("Ya existe " + outFile + "; no se sobrescribe."); return 1; }
        var plain = File.ReadAllBytes(pem);
        try
        {
            using (var ec = ECDsa.Create()) ec.ImportFromPem(Encoding.ASCII.GetString(plain));   // que sea una clave de verdad
            // DPAPI impide descifrarla desde otra cuenta, y con permisos propios otras cuentas ni siquiera pueden copiarla
            WriteOwnOnly(outFile, Native.Protect(plain));
        }
        finally { CryptographicOperations.ZeroMemory(plain); }
        Console.WriteLine("Clave cifrada en " + outFile);
        return 0;
    }

    /// <summary>
    /// Crea un archivo nuevo con permisos propios (sin heredar de la carpeta): solo tu cuenta. Así una carpeta que da
    /// lectura a otros grupos (por ejemplo a cuentas de un sandbox) no se la pasa a la clave.
    /// </summary>
    internal static void WriteOwnOnly(string path, byte[] data)
    {
        var acl = new System.Security.AccessControl.FileSecurity();
        acl.SetAccessRuleProtection(true, false);
        acl.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(
            System.Security.Principal.WindowsIdentity.GetCurrent().User!,
            System.Security.AccessControl.FileSystemRights.FullControl, System.Security.AccessControl.AccessControlType.Allow));
        using var fs = new FileInfo(path).Create(FileMode.CreateNew, System.Security.AccessControl.FileSystemRights.Write,
            FileShare.None, 4096, FileOptions.None, acl);
        fs.Write(data);
    }

    /// <summary>
    /// ¿Quién más puede abrir la clave? Mira dueño y permisos (no la abre). Solo valen tu cuenta, SYSTEM y Administradores:
    /// cualquier otro permiso (lectura, cambiar permisos…) es un problema y no se firma con ella.
    /// </summary>
    internal static string? KeyAclProblem(string path)
    {
        var fi = new FileInfo(path);
        if (!fi.Exists) return "no existe";
        if ((fi.Attributes & FileAttributes.ReparsePoint) != 0) return "es un enlace, no el archivo de la clave";
        var me = System.Security.Principal.WindowsIdentity.GetCurrent().User!;
        var trusted = new HashSet<System.Security.Principal.SecurityIdentifier> { me,
            new(System.Security.Principal.WellKnownSidType.LocalSystemSid, null),
            new(System.Security.Principal.WellKnownSidType.BuiltinAdministratorsSid, null) };
        static string Name(System.Security.Principal.SecurityIdentifier? s)
        {
            if (s is null) return "desconocido";
            try { return s.Translate(typeof(System.Security.Principal.NTAccount)).Value; } catch { return s.Value; }
        }
        var sec = fi.GetAccessControl();
        var bad = new List<string>();
        var owner = sec.GetOwner(typeof(System.Security.Principal.SecurityIdentifier)) as System.Security.Principal.SecurityIdentifier;
        if (owner is null || !trusted.Contains(owner)) bad.Add("dueño " + Name(owner));
        foreach (System.Security.AccessControl.FileSystemAccessRule r in sec.GetAccessRules(true, true, typeof(System.Security.Principal.SecurityIdentifier)))
            if (r.AccessControlType == System.Security.AccessControl.AccessControlType.Allow
                && r.IdentityReference is System.Security.Principal.SecurityIdentifier s && !trusted.Contains(s))
                bad.Add(Name(s) + (r.IsInherited ? " (heredado de la carpeta)" : ""));
        return bad.Count == 0 ? null : "la pueden abrir otras cuentas o grupos: " + string.Join(", ", bad.Distinct());
    }

    static int KeyCheck(string path)
    {
        if (KeyAclProblem(path) is { } p) { Console.WriteLine("Clave NO protegida: " + p); return 3; }
        Console.WriteLine("Clave protegida: solo tu cuenta, SYSTEM y Administradores pueden abrirla.");
        return 0;
    }

    /// <summary>
    /// Firma de una versión fuera del entorno que compila (otra cuenta de Windows o un PC sin conexión): firma las cuatro
    /// piezas de la carpeta, comprueba con la clave pública de este Puente que el manifiesto cuadra con el paquete y
    /// con Puente, y si algo no cuadra borra lo que acaba de firmar. No pisa firmas que ya existan.
    /// </summary>
    static int SignRelease(string dir, string key)
    {
        if (KeyAclProblem(key) is { } kp) { Console.Error.WriteLine("No se firma: la clave " + kp + "."); return 3; }
        var man = Path.Combine(dir, "vigia-manifest.json");
        var zips = Directory.GetFiles(dir, "Vigia-*-win-x64.zip");
        var pu = Path.Combine(dir, "Puente.exe"); var setup = Path.Combine(dir, "Vigia-Setup.exe");
        if (!File.Exists(man) || zips.Length != 1 || !File.Exists(pu) || !File.Exists(setup))
        { Console.Error.WriteLine("Faltan piezas: hacen falta un Vigia-*-win-x64.zip, Puente.exe, Vigia-Setup.exe y vigia-manifest.json."); return 1; }
        if (!File.ReadAllBytes(pu).AsSpan().SequenceEqual(File.ReadAllBytes(setup)))
        { Console.Error.WriteLine("Vigia-Setup.exe no es el mismo archivo que Puente.exe: no se firma."); return 1; }
        var files = new[] { zips[0], pu, setup, man };
        if (files.Any(f => File.Exists(f + ".sig"))) { Console.Error.WriteLine("Ya hay firmas en esa carpeta; no se pisan."); return 1; }
        using (var ec = ECDsa.Create())
        {
            LoadKey(ec, key);
            foreach (var f in files)
            {
                using var fs = File.OpenRead(f);
                File.WriteAllText(f + ".sig", Convert.ToBase64String(ec.SignData(fs, HashAlgorithmName.SHA256)));
            }
        }
        if (VerifyManifest(man) != 0 || !files.All(f => Verify(f, File.ReadAllText(f + ".sig"))))
        {
            foreach (var f in files) File.Delete(f + ".sig");
            Console.Error.WriteLine("Lo firmado no cuadra (manifiesto, paquete o clave que no es la de Vigia): se quitaron las firmas.");
            return 1;
        }
        foreach (var f in files) Console.WriteLine(Sha256(f) + "  " + Path.GetFileName(f));
        Console.WriteLine("Firmado. Compara estas huellas con las que muestre release.sh antes de publicar.");
        return 0;
    }

    /// <summary>Lee la clave: .dpapi (cifrada con tu cuenta) o .pem. Lo descifrado se borra de la memoria al terminar.</summary>
    static void LoadKey(ECDsa ec, string path)
    {
        var raw = File.ReadAllBytes(path);
        byte[]? plain = null;
        try
        {
            plain = path.EndsWith(".dpapi", StringComparison.OrdinalIgnoreCase) ? Native.Unprotect(raw) : raw;
            var chars = Encoding.ASCII.GetChars(plain);
            try { ec.ImportFromPem(chars); } finally { Array.Clear(chars); }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(raw);
            if (plain is not null && !ReferenceEquals(plain, raw)) CryptographicOperations.ZeroMemory(plain);
        }
    }
}
