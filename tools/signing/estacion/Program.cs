// VigiaFirma: herramienta del EQUIPO DE FIRMA de Vigia (separado del PC de desarrollo, sin red).
//
//   VigiaFirma nueva <carpeta> <nombre>                   clave nueva (p. ej. B): nunca se escribe en claro
//   VigiaFirma importar <clave.pem> <carpeta> <nombre> [<esperada.publica.txt>]
//                                                         pasa una clave existente (A) al mismo formato; no toca el .pem
//   VigiaFirma publica <archivo>                          clave pública y huella de un .dpapi, .respaldo.pem o .publica.txt
//   VigiaFirma comprobar-respaldo <respaldo.pem> <publica.txt>   el respaldo abre con la frase y es esa clave
//   VigiaFirma restaurar <respaldo.pem> <salida.dpapi>    recupera la clave de uso diario desde el respaldo
//   VigiaFirma verificar <carpeta-versión> <publica.txt> [<huellas.txt>]
//                                                         comprueba firmas y manifiesto con UNA clave pública concreta
//   VigiaFirma huellas <carpeta-versión>                  SHA-256 de las cuatro piezas (formato de candidato.txt)
//
// Proveedor "bitwarden-ssh-agent" (clave B Ed25519 dentro de Bitwarden Desktop; aquí nunca se ve la privada):
//   VigiaFirma publica-ssh "<ssh-ed25519 AAAA...>" <carpeta> <nombre>
//                                                         escribe vigia-<nombre>.publica.txt a partir de la clave PÚBLICA SSH
//   VigiaFirma agente [<publica.txt>]                     claves públicas que ofrece el agente (marca la que coincide)
//   VigiaFirma prueba-agente <publica.txt> <salida.txt>   firma de PRUEBA (texto que Puente nunca acepta) para ver el formato
//   VigiaFirma firmar-agente <carpeta-versión> <publica.txt> <huellas.txt>
//                                                         firma una versión: comprueba piezas y huellas, enseña qué se firma,
//                                                         pide que escribas "FIRMAR <versión>" y luego la aprobación en Bitwarden
//
// Por cada clave deja tres archivos:
//   vigia-<nombre>.dpapi         la de uso diario, cifrada con DPAPI de ESTA cuenta en ESTE equipo (otra cuenta u otro
//                                equipo no la pueden abrir) y con permisos solo para esta cuenta. Puente --sign-release la usa.
//   vigia-<nombre>.respaldo.pem  respaldo cifrado con una frase (PKCS#8, AES-256-CBC, PBKDF2-SHA256 600 000 vueltas).
//                                Sirve en cualquier equipo con la frase. Va a dos memorias USB guardadas en sitios distintos.
//   vigia-<nombre>.publica.txt   la clave PÚBLICA y su huella. Es lo único que vuelve al PC de desarrollo.
// Ninguna orden imprime, registra ni deja en disco la clave privada en claro. Códigos: 0 bien, 1 problema, 2 uso.
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

static class Program
{
    const int MinFrase = 16;
    static readonly Regex NombreRx = new("^[A-Za-z0-9-]{1,16}$", RegexOptions.CultureInvariant);
    static readonly Regex HexRx = new("^[0-9a-fA-F]{64}$", RegexOptions.CultureInvariant);
    static readonly PbeParameters Pbe = new(PbeEncryptionAlgorithm.Aes256Cbc, HashAlgorithmName.SHA256, 600_000);

    static int Main(string[] a)
    {
        Console.OutputEncoding = Encoding.UTF8;
        try
        {
            return (a.FirstOrDefault(), a.Length) switch
            {
                ("nueva", 3) => Nueva(a[1], a[2]),
                ("importar", 4 or 5) => Importar(a[1], a[2], a[3], a.Length == 5 ? a[4] : null),
                ("publica", 2) => Publica(a[1]),
                ("comprobar-respaldo", 3) => ComprobarRespaldo(a[1], a[2]),
                ("restaurar", 3) => Restaurar(a[1], a[2]),
                ("verificar", 3 or 4) => Verificar(a[1], a[2], a.Length == 4 ? a[3] : null),
                ("huellas", 2) => Huellas(a[1]),
                ("publica-ssh", 4) => PublicaSsh(a[1], a[2], a[3]),
                ("agente", 1 or 2) => AgenteLista(a.Length == 2 ? a[1] : null),
                ("prueba-agente", 3) => PruebaAgente(a[1], a[2]),
                ("firmar-agente", 4) => FirmarAgente(a[1], a[2], a[3], false),
                ("firmar-agente", 5) when a[4] == "--solo-bitwarden" => FirmarAgente(a[1], a[2], a[3], true),
                _ => Uso(),
            };
        }
        catch (Exception e) { Console.Error.WriteLine("Error: " + e.Message); return 1; }
    }

    static int Uso()
    {
        Console.Error.WriteLine("Uso: VigiaFirma nueva <carpeta> <nombre> | importar <clave.pem> <carpeta> <nombre> [<esperada.publica.txt>]\n" +
            "     | publica <archivo> | comprobar-respaldo <respaldo.pem> <publica.txt> | restaurar <respaldo.pem> <salida.dpapi>\n" +
            "     | verificar <carpeta-versión> <publica.txt> [<huellas.txt>] | huellas <carpeta-versión>\n" +
            "     | publica-ssh \"<ssh-ed25519 AAAA...>\" <carpeta> <nombre> | agente [<publica.txt>]\n" +
            "     | prueba-agente <publica.txt> <salida.txt> | firmar-agente <carpeta-versión> <publica.txt> <huellas.txt> [--solo-bitwarden]");
        return 2;
    }

    // ---------------------------------------------------------------- claves

    static int Nueva(string dir, string nombre)
    {
        using var ec = ECDsa.Create(ECCurve.NamedCurves.nistP256);   // se genera aquí, en memoria
        return Crear(ec, dir, nombre);
    }

    static int Importar(string pem, string dir, string nombre, string? esperada)
    {
        using var ec = ECDsa.Create();
        var raw = File.ReadAllBytes(pem);   // solo se lee; el .pem no se cambia, no se mueve y no se borra
        var chars = Encoding.ASCII.GetChars(raw);
        try { ec.ImportFromPem(chars); }
        finally { CryptographicOperations.ZeroMemory(raw); Array.Clear(chars); }
        if (ec.KeySize != 256) { Console.Error.WriteLine("No es una clave P-256."); return 1; }
        if (esperada is not null)
        {
            var (_, pubEsp) = LeerPublica(esperada);
            if (Pub(ec) != pubEsp) { Console.Error.WriteLine("Esa clave no es la esperada (" + Path.GetFileName(esperada) + "): no se importa nada."); return 1; }
        }
        return Crear(ec, dir, nombre);
    }

    static int Crear(ECDsa ec, string dir, string nombre)
    {
        if (!NombreRx.IsMatch(nombre)) { Console.Error.WriteLine("Nombre de clave: letras, números o guiones (máx. 16)."); return 2; }
        Directory.CreateDirectory(dir);
        string fd = Path.Combine(dir, $"vigia-{nombre}.dpapi"), fr = Path.Combine(dir, $"vigia-{nombre}.respaldo.pem"),
               fp = Path.Combine(dir, $"vigia-{nombre}.publica.txt");
        foreach (var f in new[] { fd, fr, fp })
            if (File.Exists(f)) { Console.Error.WriteLine("Ya existe " + f + "; no se sobrescribe nada."); return 1; }
        var f1 = LeerFrase($"Frase del respaldo de la clave {nombre} ({MinFrase} caracteres o más; no se muestra): ");
        var f2 = LeerFrase("Repítela: ");
        var hechos = new List<string>();
        try
        {
            if (f1.Length < MinFrase) { Console.Error.WriteLine($"La frase tiene que tener {MinFrase} caracteres o más. No se creó nada."); return 1; }
            if (!f1.AsSpan().SequenceEqual(f2)) { Console.Error.WriteLine("Las dos frases no coinciden. No se creó nada."); return 1; }
            var pub = Pub(ec);
            // 1. la de uso diario: PEM en memoria -> DPAPI -> disco. El PEM en claro nunca toca el disco.
            var der = ec.ExportPkcs8PrivateKey();
            var pemChars = PemEncoding.Write("PRIVATE KEY", der);
            var plain = Encoding.ASCII.GetBytes(pemChars);
            try { WriteOwnOnly(fd, Dpapi(plain, protect: true)); hechos.Add(fd); }
            finally { CryptographicOperations.ZeroMemory(der); Array.Clear(pemChars); CryptographicOperations.ZeroMemory(plain); }
            // 2. el respaldo: cifrado con la frase (estándar PKCS#8, se abre con cualquier herramienta compatible)
            var enc = ec.ExportEncryptedPkcs8PrivateKeyPem(f1, Pbe);
            WriteOwnOnly(fr, Encoding.ASCII.GetBytes(enc)); hechos.Add(fr);
            // 3. comprobaciones: los dos abren y son la misma clave
            using (var r = ECDsa.Create()) { r.ImportFromEncryptedPem(File.ReadAllText(fr), f1); if (Pub(r) != pub) throw new CryptographicException("el respaldo no coincide"); }
            using (var d = ECDsa.Create()) { LoadDpapi(d, fd); if (Pub(d) != pub) throw new CryptographicException("la clave cifrada no coincide"); }
            File.WriteAllText(fp, TextoPublica(nombre, pub), new UTF8Encoding(false)); hechos.Add(fp);
            Console.WriteLine($"Clave {nombre} lista en {dir}:");
            Console.WriteLine($"  {Path.GetFileName(fd)}         uso diario (solo esta cuenta en este equipo)");
            Console.WriteLine($"  {Path.GetFileName(fr)}  respaldo con frase -> dos USB en sitios distintos");
            Console.WriteLine($"  {Path.GetFileName(fp)}   PÚBLICA -> es lo único que va al PC de desarrollo");
            Imprimir(nombre, pub);
            return 0;
        }
        catch
        {
            foreach (var f in hechos) try { File.Delete(f); } catch { }
            throw;
        }
        finally { Array.Clear(f1); Array.Clear(f2); }
    }

    static int Publica(string file)
    {
        if (file.EndsWith(".publica.txt", StringComparison.OrdinalIgnoreCase))
        { var (n, p) = LeerPublica(file); Imprimir(n, p); return 0; }
        using var ec = ECDsa.Create();
        if (file.EndsWith(".dpapi", StringComparison.OrdinalIgnoreCase)) LoadDpapi(ec, file);
        else
        {
            var f = LeerFrase("Frase del respaldo: ");
            try { ec.ImportFromEncryptedPem(File.ReadAllText(file), f); } finally { Array.Clear(f); }
        }
        Imprimir(Path.GetFileName(file), Pub(ec));
        return 0;
    }

    static int ComprobarRespaldo(string resp, string publica)
    {
        var (nombre, esperada) = LeerPublica(publica);
        var f = LeerFrase("Frase del respaldo: ");
        using var ec = ECDsa.Create();
        try { ec.ImportFromEncryptedPem(File.ReadAllText(resp), f); }
        catch (CryptographicException) { Console.Error.WriteLine("El respaldo no abre con esa frase (o está dañado)."); return 1; }
        finally { Array.Clear(f); }
        if (Pub(ec) != esperada) { Console.Error.WriteLine($"El respaldo abre, pero NO es la clave {nombre}."); return 1; }
        Console.WriteLine($"Respaldo bien: abre con la frase y es la clave {nombre} (huella {Huella(esperada)}).");
        return 0;
    }

    static int Restaurar(string resp, string salida)
    {
        if (File.Exists(salida)) { Console.Error.WriteLine("Ya existe " + salida + "; no se sobrescribe."); return 1; }
        var f = LeerFrase("Frase del respaldo: ");
        using var ec = ECDsa.Create();
        try { ec.ImportFromEncryptedPem(File.ReadAllText(resp), f); }
        catch (CryptographicException) { Console.Error.WriteLine("El respaldo no abre con esa frase (o está dañado)."); return 1; }
        finally { Array.Clear(f); }
        var der = ec.ExportPkcs8PrivateKey(); var pem = PemEncoding.Write("PRIVATE KEY", der); var plain = Encoding.ASCII.GetBytes(pem);
        try { WriteOwnOnly(salida, Dpapi(plain, protect: true)); }
        finally { CryptographicOperations.ZeroMemory(der); Array.Clear(pem); CryptographicOperations.ZeroMemory(plain); }
        using (var d = ECDsa.Create()) { LoadDpapi(d, salida); if (Pub(d) != Pub(ec)) { File.Delete(salida); Console.Error.WriteLine("La clave restaurada no coincide."); return 1; } }
        Console.WriteLine("Restaurada en " + salida + " (solo esta cuenta en este equipo).");
        Imprimir(Path.GetFileName(resp), Pub(ec));
        return 0;
    }

    // ---------------------------------------------------------------- comprobación de una versión firmada

    /// <summary>
    /// Comprueba una carpeta de versión con UNA clave pública concreta (no con la lista de confianza de Puente):
    /// manifiesto firmado, de Vigia y con la versión de su zip; zip y Puente.exe con el tamaño y el SHA-256 del manifiesto
    /// y su firma; Vigia-Setup.exe igual a Puente.exe y firmado. Con huellas.txt (llevado aparte), además, cada pieza tiene
    /// que ser exactamente la anotada: así no se puede cambiar el manifiesto por otro firmado (otra versión, otro zip).
    /// </summary>
    static int Verificar(string dir, string publica, string? huellas)
    {
        var (nombre, pub) = LeerPublica(publica);
        var ed = Ed25519Firma.RawFromSpki(pub);   // B (Bitwarden) es Ed25519; A es P-256
        using var ec = ECDsa.Create();
        if (ed is null) ec.ImportSubjectPublicKeyInfo(Convert.FromBase64String(pub), out _);
        int bad = 0;
        void Res(bool ok, string what) { if (!ok) bad++; Console.WriteLine((ok ? "OK   " : "FAIL ") + what); }
        bool Firma(string f)
        {
            if (!File.Exists(f) || !File.Exists(f + ".sig")) return false;
            var st = File.ReadAllText(f + ".sig");
            if (ed is not null) return Ed25519Firma.VerifyHash(Sha(f), st, ed);
            return Sig(st) is { } s && ec.VerifyData(File.ReadAllBytes(f), s, HashAlgorithmName.SHA256);
        }

        var man = Path.Combine(dir, "vigia-manifest.json");
        Res(Firma(man), $"el manifiesto está firmado con la clave {nombre}");
        JsonObject? o = null;
        try { o = JsonNode.Parse(File.ReadAllBytes(man)) as JsonObject; } catch { }
        var ver = (string?)o?["version"];
        Res(o is not null && (int?)o["schema"] == 1 && (string?)o["product"] == "Vigia" && ver is not null && Regex.IsMatch(ver, @"^\d+\.\d+\.\d+$"),
            $"el manifiesto es de Vigia ({ver ?? "?"})");
        var zipName = $"Vigia-{ver}-win-x64.zip";
        bool Pieza(string key, string name)
        {
            var p = o?[key] as JsonObject; var f = Path.Combine(dir, name);
            return p is not null && (string?)p["name"] == name && File.Exists(f) && (long?)p["size"] == new FileInfo(f).Length
                && string.Equals((string?)p["sha256"], Sha(f), StringComparison.OrdinalIgnoreCase);
        }
        Res(Pieza("package", zipName), $"{zipName}: nombre, tamaño y SHA-256 del manifiesto");
        Res(Firma(Path.Combine(dir, zipName)), $"{zipName}: firmado con la clave {nombre}");
        Res(Pieza("puente", "Puente.exe"), "Puente.exe: tamaño y SHA-256 del manifiesto");
        Res(Firma(Path.Combine(dir, "Puente.exe")), $"Puente.exe: firmado con la clave {nombre}");
        var setup = Path.Combine(dir, "Vigia-Setup.exe");
        Res(File.Exists(setup) && File.Exists(Path.Combine(dir, "Puente.exe")) && Sha(setup) == Sha(Path.Combine(dir, "Puente.exe")) && Firma(setup),
            $"Vigia-Setup.exe = Puente.exe y firmado con la clave {nombre}");
        if (huellas is not null)
        {
            var want = LeerHuellas(huellas);
            var names = new[] { zipName, "Puente.exe", "Vigia-Setup.exe", "vigia-manifest.json" };
            Res(want.Count == 4 && names.All(n => want.TryGetValue(n, out var h) && File.Exists(Path.Combine(dir, n)) && h == Sha(Path.Combine(dir, n))),
                "las cuatro piezas son exactamente las de " + Path.GetFileName(huellas));
        }
        Console.WriteLine(bad == 0 ? $"Versión {ver}: todo bien con la clave {nombre} (huella {Huella(pub)})." : $"{bad} fallo(s): NO sirve.");
        return bad == 0 ? 0 : 1;
    }

    static int Huellas(string dir)
    {
        var zips = Directory.GetFiles(dir, "Vigia-*-win-x64.zip");
        if (zips.Length != 1) { Console.Error.WriteLine("Tiene que haber un solo Vigia-*-win-x64.zip."); return 1; }
        foreach (var f in new[] { zips[0], Path.Combine(dir, "Puente.exe"), Path.Combine(dir, "Vigia-Setup.exe"), Path.Combine(dir, "vigia-manifest.json") })
            Console.WriteLine($"sha256 {Sha(f)} *{Path.GetFileName(f)}");
        return 0;
    }

    // ---------------------------------------------------------------- proveedor bitwarden-ssh-agent

    static byte[] PublicaEd25519(string publica, out string nombre)
    {
        var (n, pub) = LeerPublica(publica);
        nombre = n;
        return Ed25519Firma.RawFromSpki(pub) ?? throw new InvalidDataException(Path.GetFileName(publica) + " no es una clave Ed25519 (el agente de Bitwarden firma con Ed25519).");
    }

    static int PublicaSsh(string lineOrFile, string dir, string nombre)
    {
        if (!NombreRx.IsMatch(nombre)) { Console.Error.WriteLine("Nombre de clave: letras, números o guiones (máx. 16)."); return 2; }
        var line = File.Exists(lineOrFile) ? File.ReadAllText(lineOrFile) : lineOrFile;
        if (line.Contains("PRIVATE", StringComparison.OrdinalIgnoreCase)) { Console.Error.WriteLine("Eso parece una clave PRIVADA. Solo se usa la pública (ssh-ed25519 AAAA...)."); return 1; }
        var raw = Agente.FromOpenSshLine(line);
        var spki = Ed25519Firma.SpkiFromRaw(raw);
        Directory.CreateDirectory(dir);
        var fp = Path.Combine(dir, $"vigia-{nombre}.publica.txt");
        if (File.Exists(fp)) { Console.Error.WriteLine("Ya existe " + fp + "; no se sobrescribe."); return 1; }
        File.WriteAllText(fp, TextoPublica(nombre, spki), new UTF8Encoding(false));
        Console.WriteLine($"Escrito {fp} (Ed25519, como la ve Bitwarden: {Agente.SshFingerprint(raw)})");
        Imprimir(nombre, spki);
        return 0;
    }

    static int AgenteLista(string? publica)
    {
        byte[]? want = publica is null ? null : PublicaEd25519(publica, out _);
        var ids = Agente.Identities();
        Console.WriteLine($"El agente SSH ofrece {ids.Count} clave(s) (solo públicas):");
        bool found = false;
        foreach (var (type, blob, comment) in ids)
        {
            var raw = Agente.Ed25519Raw(blob);
            var fp = "SHA256:" + Convert.ToBase64String(SHA256.HashData(blob)).TrimEnd('=');
            var match = want is not null && raw is not null && raw.AsSpan().SequenceEqual(want);
            found |= match;
            Console.WriteLine($"  {type} {fp} \"{comment}\"{(match ? "   <- es la de " + Path.GetFileName(publica) : "")}");
        }
        if (want is not null && !found) { Console.Error.WriteLine("La clave de " + Path.GetFileName(publica) + " NO está en el agente."); return 1; }
        return 0;
    }

    /// <summary>
    /// Pide confirmación escrita. Con el agente real: solo desde una consola de verdad y no lanzado por un agente de IA o
    /// un automatismo (comprobación de buena fe, no una barrera). La aprobación que vale es la de Bitwarden.
    /// </summary>
    static bool Confirmar(string palabra)
    {
        if (Agente.PipeLab is null)
        {
            if (Console.IsInputRedirected) { Console.Error.WriteLine("La firma con Bitwarden solo se hace desde una ventana de PowerShell abierta por ti (entrada no interactiva)."); return false; }
            var anc = Agente.Ancestors();
            string[] veto = ["hermes", "codex", "claude", "opencode", "antigravity", "agy", "node", "python", "bash", "mintty", "uv"];
            if (anc.FirstOrDefault(n => veto.Any(v => Path.GetFileNameWithoutExtension(n).Contains(v, StringComparison.OrdinalIgnoreCase))) is { } who)
            { Console.Error.WriteLine($"No se firma: esta orden la lanzó {who}. Ábrela tú en una ventana de PowerShell nueva."); return false; }
        }
        Console.Error.Write($"Para seguir escribe exactamente  {palabra}  y pulsa Enter (cualquier otra cosa cancela): ");
        var r = Console.ReadLine();
        if (r?.Trim() != palabra) { Console.Error.WriteLine("Cancelado: no se pidió ninguna firma."); return false; }
        return true;
    }

    const int AgentTimeoutMs = 180_000;

    static int PruebaAgente(string publica, string salida)
    {
        var raw = PublicaEd25519(publica, out var nombre);
        if (File.Exists(salida)) { Console.Error.WriteLine("Ya existe " + salida + "; no se sobrescribe."); return 1; }
        // texto de PRUEBA: otro prefijo de dominio, así que Puente nunca lo acepta como firma de una versión
        var msg = Encoding.UTF8.GetBytes($"vigia-prueba-agente 1\nfecha {DateTime.UtcNow:yyyy-MM-ddTHH:mm:ssZ}\nazar {Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant()}\n");
        Console.WriteLine("FIRMA DE PRUEBA (no sirve para publicar; Puente la rechaza). Se pedirá a Bitwarden que firme este texto:");
        foreach (var l in Encoding.UTF8.GetString(msg).TrimEnd('\n').Split('\n')) Console.WriteLine("  | " + l);
        Console.WriteLine($"  SHA-256 del texto: {Convert.ToHexString(SHA256.HashData(msg)).ToLowerInvariant()}  ({msg.Length} bytes)");
        Console.WriteLine($"  clave: {nombre}  {Agente.SshFingerprint(raw)}");
        if (!Confirmar("PRUEBA")) return 1;
        Console.WriteLine("Aprueba la solicitud en Bitwarden (tienes 3 minutos)...");
        var sig = Agente.SignEd25519(raw, msg, AgentTimeoutMs);
        if (!Ed25519Firma.Verify(raw, msg, sig)) { Console.Error.WriteLine("El agente devolvió una firma que NO verifica con la clave " + nombre + "."); return 1; }
        File.WriteAllText(salida, $"vigia-prueba-agente-resultado 1\nmensaje {Convert.ToBase64String(msg)}\nfirma {Convert.ToBase64String(sig)}\n", new UTF8Encoding(false));
        Console.WriteLine($"OK: firma Ed25519 de 64 bytes que verifica con la clave {nombre}. Guardada en {salida} (solo datos públicos).");
        Console.WriteLine("Compruébala aparte con:  node tools/signing/verificar-b.js <publica.txt> --prueba " + salida);
        return 0;
    }

    /// <summary>
    /// Firma una versión con B mediante el agente: una sola aprobación en Bitwarden, sobre la declaración que lista el
    /// SHA-256 de las cuatro piezas. Antes comprueba piezas, manifiesto y la hoja de huellas llevada aparte; después
    /// vuelve a calcular los SHA-256 (nada cambió mientras se aprobaba) y verifica la firma con la clave pública B.
    /// </summary>
    static int FirmarAgente(string dir, string publica, string huellas, bool soloBitwarden)
    {
        var raw = PublicaEd25519(publica, out var nombre);
        var zips = Directory.GetFiles(dir, "Vigia-*-win-x64.zip");
        string pu = Path.Combine(dir, "Puente.exe"), setup = Path.Combine(dir, "Vigia-Setup.exe"), man = Path.Combine(dir, "vigia-manifest.json");
        if (zips.Length != 1 || !File.Exists(pu) || !File.Exists(setup) || !File.Exists(man))
        { Console.Error.WriteLine("Faltan piezas: un Vigia-*-win-x64.zip, Puente.exe, Vigia-Setup.exe y vigia-manifest.json."); return 1; }
        string[] files = [zips[0], pu, setup, man];
        if (files.Any(f => File.Exists(f + ".sig"))) { Console.Error.WriteLine("Ya hay firmas en esa carpeta; no se pisan."); return 1; }
        var h = files.ToDictionary(f => f, Sha);
        JsonObject? o = null;
        try { o = JsonNode.Parse(File.ReadAllBytes(man)) as JsonObject; } catch { }
        var ver = (string?)o?["version"];
        if (o is null || (int?)o["schema"] != 1 || (string?)o["product"] != "Vigia" || ver is null || !Regex.IsMatch(ver, @"^\d+\.\d+\.\d+$"))
        { Console.Error.WriteLine("El manifiesto no es de Vigia."); return 1; }
        bool Pieza(string key, string f) => o[key] is JsonObject p && (string?)p["name"] == Path.GetFileName(f)
            && (long?)p["size"] == new FileInfo(f).Length && string.Equals((string?)p["sha256"], h[f], StringComparison.OrdinalIgnoreCase);
        if (Path.GetFileName(zips[0]) != $"Vigia-{ver}-win-x64.zip" || !Pieza("package", zips[0]) || !Pieza("puente", pu))
        { Console.Error.WriteLine("El zip o Puente.exe no coinciden con el manifiesto (nombre, tamaño o SHA-256)."); return 1; }
        if (h[pu] != h[setup]) { Console.Error.WriteLine("Vigia-Setup.exe no es el mismo archivo que Puente.exe."); return 1; }
        var want = LeerHuellas(huellas);
        if (want.Count != 4 || files.Any(f => !want.TryGetValue(Path.GetFileName(f), out var w) || w != h[f]))
        { Console.Error.WriteLine("Las piezas NO son exactamente las de " + Path.GetFileName(huellas) + ": no se firma."); return 1; }

        var decl = Ed25519Firma.Declaracion(ver, files.Select(f => (h[f], Path.GetFileName(f))));
        var declSha = Convert.ToHexString(SHA256.HashData(decl)).ToLowerInvariant();
        Console.WriteLine($"VERSIÓN {ver}  —  se firmará con la clave {nombre} ({Agente.SshFingerprint(raw)})");
        foreach (var f in files) Console.WriteLine($"  {h[f]}  {new FileInfo(f).Length,12:N0} B  {Path.GetFileName(f)}");
        Console.WriteLine($"  declaración que firma Bitwarden: SHA-256 {declSha} ({decl.Length} bytes)");
        Console.WriteLine("Compara estas huellas con tu hoja (" + Path.GetFileName(huellas) + ") o calcúlalas tú:  Get-FileHash -Algorithm SHA256 <archivo>");
        // --solo-bitwarden (decisión del dueño, 31-10-2026): sin palabra escrita; la única aprobación es la de Bitwarden,
        // que se pide una vez por versión. La versión y estas huellas se le enseñan antes por otro lado (el chat).
        if (soloBitwarden) Console.WriteLine("Sin confirmación escrita: la única aprobación es la de Bitwarden.");
        else if (!Confirmar("FIRMAR " + ver)) return 1;
        if (files.Any(f => Sha(f) != h[f])) { Console.Error.WriteLine("Algo cambió después de revisarlo: no se pide la firma."); return 1; }
        Console.WriteLine("Aprueba la solicitud en Bitwarden (tienes 3 minutos)...");
        var sig = Agente.SignEd25519(raw, decl, AgentTimeoutMs);
        if (!Ed25519Firma.Verify(raw, decl, sig)) { Console.Error.WriteLine("La firma devuelta NO verifica con la clave " + nombre + ": no se escribe nada."); return 1; }
        if (files.Any(f => Sha(f) != h[f])) { Console.Error.WriteLine("Algo cambió mientras se firmaba: no se escribe nada."); return 1; }
        var text = Ed25519Firma.SigText(decl, sig);
        var hechos = new List<string>();
        try
        {
            foreach (var f in files) { using (var w = new FileStream(f + ".sig", FileMode.CreateNew)) w.Write(Encoding.ASCII.GetBytes(text)); hechos.Add(f + ".sig"); }
            foreach (var f in files) if (!Ed25519Firma.VerifyHash(Sha(f), File.ReadAllText(f + ".sig"), raw)) throw new CryptographicException(Path.GetFileName(f) + ": la firma escrita no verifica");
        }
        catch { foreach (var s in hechos) try { File.Delete(s); } catch { } throw; }
        // registro sin nada secreto: versión, huellas, huella de la declaración y de la clave pública
        File.AppendAllText(Path.Combine(dir, "firma-b.txt"), $"{DateTime.UtcNow:yyyy-MM-ddTHH:mm:ssZ} version {ver} clave {nombre} {Agente.SshFingerprint(raw)} declaracion {declSha}\n"
            + string.Concat(files.Select(f => $"  sha256 {h[f]} {Path.GetFileName(f)}\n")), new UTF8Encoding(false));
        Console.WriteLine($"Firmada la versión {ver} con la clave {nombre}: cuatro .sig escritos y comprobados.");
        Console.WriteLine($"Compruébala aparte:  VigiaFirma verificar \"{dir}\" \"{publica}\" \"{huellas}\"   y   node tools/signing/verificar-b.js \"{publica}\" <archivo>");
        return 0;
    }

    // ---------------------------------------------------------------- utilidades

    internal static Dictionary<string, string> LeerHuellas(string file)
    {
        var d = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (Match m in Regex.Matches(File.ReadAllText(file), @"^(?:sha256 )?([0-9a-fA-F]{64}) [ *]?(\S+)\s*$", RegexOptions.Multiline))
            d[m.Groups[2].Value] = m.Groups[1].Value.ToLowerInvariant();
        return d;
    }

    static string TextoPublica(string nombre, string pub) =>
        $"vigia-clave-publica 1\nnombre {nombre}\npublica {pub}\nhuella {Huella(pub)}\n";

    /// <summary>Lee un .publica.txt y comprueba que la clave es P-256 y que la huella anotada es la suya.</summary>
    internal static (string nombre, string pub) LeerPublica(string file)
    {
        var t = File.ReadAllText(file);
        string? G(string k) => Regex.Match(t, "^" + k + @" (\S+)\s*$", RegexOptions.Multiline) is { Success: true } m ? m.Groups[1].Value : null;
        var nombre = G("nombre"); var pub = G("publica"); var h = G("huella");
        if (!t.StartsWith("vigia-clave-publica 1") || nombre is null || pub is null || h is null)
            throw new InvalidDataException(Path.GetFileName(file) + " no es un archivo de clave pública de Vigia.");
        if (Ed25519Firma.RawFromSpki(pub) is null)
        {
            using var ec = ECDsa.Create();
            ec.ImportSubjectPublicKeyInfo(Convert.FromBase64String(pub), out _);
            if (ec.KeySize != 256 || Pub(ec) != pub) throw new InvalidDataException(Path.GetFileName(file) + ": la clave no es P-256 ni Ed25519.");
        }
        if (!string.Equals(h, Huella(pub), StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException(Path.GetFileName(file) + ": la huella no corresponde a la clave.");
        return (nombre, pub);
    }

    static string Pub(ECDsa ec) => Convert.ToBase64String(ec.ExportSubjectPublicKeyInfo());
    static string Huella(string pub) => Convert.ToHexString(SHA256.HashData(Convert.FromBase64String(pub))).ToLowerInvariant();
    static string Sha(string f) { using var s = File.OpenRead(f); return Convert.ToHexString(SHA256.HashData(s)).ToLowerInvariant(); }
    static byte[]? Sig(string b64) { try { var s = Convert.FromBase64String(b64.Trim()); return s.Length == 64 ? s : null; } catch { return null; } }

    static void Imprimir(string nombre, string pub)
    {
        var h = Huella(pub);
        Console.WriteLine($"clave {nombre}");
        Console.WriteLine("  pública: " + pub);
        Console.WriteLine("  huella:  " + string.Join(" ", Enumerable.Range(0, 16).Select(i => h.Substring(i * 4, 4))));
    }

    static char[] LeerFrase(string prompt)
    {
        Console.Error.Write(prompt);
        if (Console.IsInputRedirected) return (Console.ReadLine() ?? "").ToCharArray();   // solo para las pruebas automáticas
        var buf = new List<char>();
        while (true)
        {
            var k = Console.ReadKey(intercept: true);
            if (k.Key == ConsoleKey.Enter) break;
            if (k.Key == ConsoleKey.Backspace) { if (buf.Count > 0) buf.RemoveAt(buf.Count - 1); continue; }
            if (!char.IsControl(k.KeyChar)) buf.Add(k.KeyChar);
        }
        Console.Error.WriteLine();
        var r = buf.ToArray();
        for (int i = 0; i < buf.Count; i++) buf[i] = '\0';
        return r;
    }

    static void LoadDpapi(ECDsa ec, string path)
    {
        var raw = File.ReadAllBytes(path);
        var plain = Dpapi(raw, protect: false);
        var chars = Encoding.ASCII.GetChars(plain);
        try { ec.ImportFromPem(chars); }
        finally { CryptographicOperations.ZeroMemory(plain); Array.Clear(chars); }
    }

    /// <summary>Archivo nuevo con permisos propios (sin heredar): solo esta cuenta. No sobrescribe.</summary>
    static void WriteOwnOnly(string path, byte[] data)
    {
        var acl = new FileSecurity();
        acl.SetAccessRuleProtection(true, false);
        acl.AddAccessRule(new FileSystemAccessRule(WindowsIdentity.GetCurrent().User!, FileSystemRights.FullControl, AccessControlType.Allow));
        using var fs = new FileInfo(path).Create(FileMode.CreateNew, FileSystemRights.Write, FileShare.None, 4096, FileOptions.None, acl);
        fs.Write(data);
    }

    // DPAPI de la cuenta actual, con la misma entropía que Puente (Native.cs): Puente --sign-release abre estos .dpapi
    [StructLayout(LayoutKind.Sequential)] struct Blob { public int cb; public IntPtr pb; }
    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool CryptProtectData(ref Blob d, string? desc, ref Blob ent, IntPtr r, IntPtr p, int fl, out Blob o);
    [DllImport("crypt32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool CryptUnprotectData(ref Blob d, IntPtr desc, ref Blob ent, IntPtr r, IntPtr p, int fl, out Blob o);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
    static readonly byte[] Entropy = "Vigia.release-key.v1"u8.ToArray();

    static byte[] Dpapi(byte[] input, bool protect)
    {
        var hIn = GCHandle.Alloc(input, GCHandleType.Pinned); var hEnt = GCHandle.Alloc(Entropy, GCHandleType.Pinned);
        try
        {
            var i = new Blob { cb = input.Length, pb = hIn.AddrOfPinnedObject() };
            var e = new Blob { cb = Entropy.Length, pb = hEnt.AddrOfPinnedObject() };
            bool ok = protect ? CryptProtectData(ref i, "Vigia release key", ref e, IntPtr.Zero, IntPtr.Zero, 1, out var o)
                              : CryptUnprotectData(ref i, IntPtr.Zero, ref e, IntPtr.Zero, IntPtr.Zero, 1, out o);
            if (!ok) throw new CryptographicException("Windows no pudo " + (protect ? "proteger" : "abrir") + " la clave (error " + Marshal.GetLastWin32Error() + "). ¿Es de otra cuenta u otro equipo?");
            try { var r = new byte[o.cb]; Marshal.Copy(o.pb, r, 0, o.cb); return r; }
            finally { for (int k = 0; k < o.cb; k++) Marshal.WriteByte(o.pb, k, 0); LocalFree(o.pb); }
        }
        finally { hIn.Free(); hEnt.Free(); }
    }
}
