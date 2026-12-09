using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;

/// <summary>
/// Instalador completo de Vigia (sin internet):
///   Vigia-Setup-Completo.exe              instala como Vigia-Setup.exe, pero con todo dentro
///   Vigia-Setup-Completo.exe --quiet      sin ventana (lo usa la Microsoft Store); el UAC sí sale
///   Vigia-Setup-Completo.exe --extraer DIR   solo saca las piezas a DIR y comprueba el Puente (para pruebas)
/// Códigos: los de Puente (0 bien, 1223 UAC cancelado…); 20 el paquete de dentro no está entero, 21 no se pudo
/// sacar a la carpeta temporal, 22 el Puente sacado no es el del manifiesto, 23 Windows no dejó abrirlo.
/// </summary>
static class Program
{
    const string Manifest = "vigia-manifest.json";
    static readonly string[] Needed = [Manifest, Manifest + ".sig", "Puente.exe", "Puente.exe.sig"];

    static int Main(string[] args)
    {
        var quiet = args.Contains("--quiet");
        var asm = Assembly.GetExecutingAssembly();
        var names = asm.GetManifestResourceNames().Where(n => n.StartsWith("payload/")).Select(n => n["payload/".Length..]).ToArray();
        string? zip = null, puenteSha = null;
        try
        {
            using var ms = asm.GetManifestResourceStream("payload/" + Manifest);
            if (ms is not null)
            {
                using var doc = JsonDocument.Parse(ms);
                zip = doc.RootElement.GetProperty("package").GetProperty("name").GetString();
                puenteSha = doc.RootElement.GetProperty("puente").GetProperty("sha256").GetString();
            }
        }
        catch { }
        if (zip is null || puenteSha is null || Needed.Append(zip).Append(zip + ".sig").Any(n => !names.Contains(n)))
            return Fail(20, quiet, "Este instalador está incompleto. Baja otra vez el instalador de Vigia.", "This installer is incomplete. Download the Vigia installer again.");

        var extract = Arg(args, "--extraer");
        var dir = extract is not null ? Path.GetFullPath(extract)
            : Path.Combine(Path.GetTempPath(), "Vigia-Completo-" + Guid.NewGuid().ToString("N")[..12]);
        try
        {
            Directory.CreateDirectory(dir);
            foreach (var n in names)
            {
                using var src = asm.GetManifestResourceStream("payload/" + n)!;
                using var dst = new FileStream(Path.Combine(dir, n), FileMode.Create, FileAccess.Write, FileShare.None);
                src.CopyTo(dst);
            }
        }
        catch (Exception e)
        {
            Clean(dir, extract);
            return Fail(21, quiet, "No se pudo preparar la instalación en la carpeta temporal (" + e.Message + ").", "Could not prepare the installation in the temp folder (" + e.Message + ").");
        }

        var exe = Path.Combine(dir, "Puente.exe");
        // Se deja abierto sin permiso de escribir ni borrar mientras corre: nadie lo cambia entre la comprobación y el arranque.
        FileStream hold;
        try { hold = new FileStream(exe, FileMode.Open, FileAccess.Read, FileShare.Read); }
        catch (Exception e) { Clean(dir, extract); return Fail(23, quiet, "Windows no dejó abrir el instalador (" + e.Message + ").", "Windows would not open the installer (" + e.Message + ")."); }
        using (hold)
        {
            var sha = Convert.ToHexString(SHA256.HashData(hold));
            if (!string.Equals(sha, puenteSha, StringComparison.OrdinalIgnoreCase))
            {
                hold.Dispose(); Clean(dir, extract);
                return Fail(22, quiet, "El instalador de dentro no coincide con la publicación firmada. No se instaló nada.", "The installer inside does not match the signed release. Nothing was installed.");
            }
            if (extract is not null) { Console.WriteLine("OK " + string.Join(' ', names.Order())); return 0; }

            var psi = new ProcessStartInfo(exe) { UseShellExecute = false, WorkingDirectory = dir };
            psi.ArgumentList.Add("--offline"); psi.ArgumentList.Add(dir);
            foreach (var a in args) psi.ArgumentList.Add(a);
            int code;
            try
            {
                using var p = Process.Start(psi)!;
                p.WaitForExit();
                code = p.ExitCode;
            }
            catch (System.ComponentModel.Win32Exception e)
            {
                hold.Dispose(); Clean(dir, extract);
                return Fail(23, quiet, $"Windows no dejó abrir el instalador (error {e.NativeErrorCode}). Puede ser el antivirus.", $"Windows would not open the installer (error {e.NativeErrorCode}). It may be your antivirus.");
            }
            hold.Dispose();
            Clean(dir, extract);
            return code;
        }
    }

    static string? Arg(string[] a, string name) { var i = Array.IndexOf(a, name); return i >= 0 && i + 1 < a.Length ? a[i + 1] : null; }

    static void Clean(string dir, string? keep)
    {
        if (keep is not null) return;
        for (var i = 0; i < 5; i++)
        {
            try { Directory.Delete(dir, true); return; } catch { Thread.Sleep(400); }
        }
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int MessageBoxW(IntPtr h, string text, string caption, uint type);
    [DllImport("kernel32.dll")] static extern ushort GetUserDefaultUILanguage();

    static int Fail(int code, bool quiet, string es, string en)
    {
        if (!quiet)
        {
            var spanish = (GetUserDefaultUILanguage() & 0x3FF) == 0x0A;
            MessageBoxW(IntPtr.Zero, spanish ? es : en, spanish ? "Instalador de Vigia" : "Vigia installer", 0x10);
        }
        return code;
    }
}
