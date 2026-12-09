#if PUENTE_TEST
using System.Runtime.InteropServices;
using System.Security.Principal;
using Microsoft.Win32.SafeHandles;

/// <summary>
/// Solo en la compilación de pruebas (tools/installer-test.js). Hace de «usuario sin permisos» sin crear cuentas ni
/// tocar UAC: pide a Windows un token SAFER de usuario normal (el grupo Administradores queda como solo-denegar)
/// y con él intenta escribir, crear, borrar y renombrar. Así se comprueba de verdad que tu usuario no puede cambiar
/// los .exe/.dll de la instalación, y que sí puede escribir en su propia carpeta (control).
/// </summary>
static class TestHooks
{
    [DllImport("advapi32.dll", SetLastError = true)]
    static extern bool SaferCreateLevel(uint scopeId, uint levelId, uint openFlags, out IntPtr level, IntPtr reserved);
    [DllImport("advapi32.dll", SetLastError = true)]
    static extern bool SaferComputeTokenFromLevel(IntPtr level, IntPtr inToken, out IntPtr outToken, uint flags, IntPtr reserved);
    [DllImport("advapi32.dll")] static extern bool SaferCloseLevel(IntPtr level);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr sec, uint disposition, uint flags, IntPtr template);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr CreateWindowExW(uint ex, string cls, string title, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr param);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);

    /// <summary>Ventana que nunca se muestra (sin WS_VISIBLE): dueña del portapapeles en --copy-test.</summary>
    public static IntPtr HiddenWindow() => CreateWindowExW(0, "STATIC", "installer-test", 0, 0, 0, 0, 0, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
    public static void Destroy(IntPtr h) => DestroyWindow(h);

    /// <summary>
    /// --self-move-test &lt;destino&gt;: mueve su propio .exe (como al pasar de Puente.exe a Vigia-Setup.exe o al
    /// actualizarse) y después usa piezas que hasta ahí no había usado: el JSON del diario (donde caía 2.0.11), la red,
    /// el zip y la lista de procesos. 0 = siguió entero; si .NET necesita leer del .exe movido, cae con FileNotFoundException.
    /// </summary>
    public static int SelfMove(string dest)
    {
        File.Move(Environment.ProcessPath!, dest);
        var json = new System.Text.Json.Nodes.JsonObject { ["op"] = "install", ["at"] = DateTime.UtcNow.ToString("o") }.ToJsonString();
        using var http = new HttpClient();
        using var ms = new MemoryStream();
        using (var z = new System.IO.Compression.ZipArchive(ms, System.IO.Compression.ZipArchiveMode.Create, true)) z.CreateEntry("x.txt");
        var procs = System.Diagnostics.Process.GetProcesses().Length;
        Console.WriteLine($"siguió entero tras mover su .exe (json {json.Length} B, {procs} procesos, {Puente.Program.LoadedForTest} piezas cargadas al empezar)");
        return 0;
    }

    /// <summary>--as-user &lt;archivo&gt;: 4 intentos sobre el archivo y su carpeta. Imprime una línea por intento; exit = cuántos funcionaron.</summary>
    public static int AsUser(string file)
    {
        if (!SaferCreateLevel(2 /*USER*/, 0x20000 /*NORMALUSER*/, 1 /*OPEN*/, out var level, IntPtr.Zero)) { Console.WriteLine("ERROR SaferCreateLevel"); return 100; }
        try
        {
            if (!SaferComputeTokenFromLevel(level, IntPtr.Zero, out var tok, 0, IntPtr.Zero)) { Console.WriteLine("ERROR SaferComputeTokenFromLevel"); return 100; }
            using var h = new SafeAccessTokenHandle(tok);
            using (var id = new WindowsIdentity(tok))
            {
                var admin = new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
                Console.WriteLine("token: administrador=" + admin);
                if (admin) return 100;   // el token no quedó limitado: la prueba no valdría
            }
            return WindowsIdentity.RunImpersonated(h, () =>
            {
                int ok = 0;
                var dir = Path.GetDirectoryName(Path.GetFullPath(file))!;
                void T(string what, Action a)
                {
                    try { a(); ok++; Console.WriteLine("PUEDE    " + what); }
                    catch (Exception e) when (e is UnauthorizedAccessException or IOException) { Console.WriteLine("NO PUEDE " + what); }
                }
                T("escribir " + Path.GetFileName(file), () => { using var f = new FileStream(file, FileMode.Open, FileAccess.Write, FileShare.ReadWrite); });
                var nuevo = Path.Combine(dir, "plantado-" + Guid.NewGuid().ToString("N")[..6] + ".dll");
                T("crear un .dll al lado", () => { using (new FileStream(nuevo, FileMode.CreateNew, FileAccess.Write)) { } File.Delete(nuevo); });
                T("renombrar " + Path.GetFileName(file), () => { File.Move(file, file + ".x"); File.Move(file + ".x", file); });
                T("borrar " + Path.GetFileName(file), () =>
                {
                    // se pide el derecho de borrar (DELETE) sin borrar: si Windows da el permiso, se podría borrar
                    using var hf = CreateFileW(file, 0x00010000 /*DELETE*/, 7 /*compartir todo*/, IntPtr.Zero, 3 /*OPEN_EXISTING*/, 0, IntPtr.Zero);
                    if (hf.IsInvalid) throw new UnauthorizedAccessException();
                });
                return ok;
            });
        }
        finally { SaferCloseLevel(level); }
    }
    /// <summary>
    /// Hace de antivirus en un momento fijo de la instalación (PUENTE_TEST_AV = "momento:acción:archivo[:ms]", varias con «;»):
    /// quitar = lo borra (cuarentena), vaciar = lo deja en 0 bytes, abrir = lo tiene abierto sin dejar borrar ni mover
    /// durante ms (revisándolo), bloquear = le niega ejecutar a todos (no deja abrir el .exe).
    /// </summary>
    public static void Av(string point, string dir)
    {
        foreach (var spec in (Environment.GetEnvironmentVariable("PUENTE_TEST_AV") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries))
        {
            var p = spec.Split(':');
            if (p.Length < 3 || p[0] != point) continue;
            var f = Path.Combine(dir, p[2]);
            switch (p[1])
            {
                case "quitar": File.Delete(f); break;
                case "vaciar": File.WriteAllBytes(f, []); break;
                case "abrir":
                    var fs = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.Read);
                    var ms = p.Length > 3 ? int.Parse(p[3]) : 5000;
                    new Thread(() => { Thread.Sleep(ms); fs.Dispose(); }) { IsBackground = true }.Start();
                    break;
                case "bloquear":
                    var fi = new FileInfo(f);
                    var acl = fi.GetAccessControl();
                    acl.AddAccessRule(new System.Security.AccessControl.FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.WorldSid, null),
                        System.Security.AccessControl.FileSystemRights.ExecuteFile, System.Security.AccessControl.AccessControlType.Deny));
                    fi.SetAccessControl(acl);
                    break;
            }
        }
    }

}
#endif
