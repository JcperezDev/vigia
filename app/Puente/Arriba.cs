using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using VigiaStartup;

namespace Puente;

/// <summary>
/// Permisos de una carpeta de arriba de la de Vigia (C:\ o Archivos de programa) que dejan a una cuenta normal borrar o
/// renombrar lo que hay dentro. Windows no viene así: en C:\ «Usuarios autenticados» solo puede crear carpetas, y su
/// «Modificar» vale para lo de dentro, no para C:\. Con ese permiso, alguien sin administrador podría apartar Archivos de
/// programa y poner otra cosa en su sitio; Vigia se abre como administrador, así que el instalador para.
///
/// El arreglo (solo si el usuario lo acepta): a esa carpeta, y solo a ella, se le quita a esas cuentas borrar, borrar lo
/// de dentro, cambiar permisos y tomar posesión. La parte que heredan las carpetas de dentro queda igual (la misma regla,
/// marcada «solo para lo de dentro»), así que nada de dentro cambia. Se escribe con SetFileSecurity, que no recorre el
/// disco; Explorer, icacls y SetNamedSecurityInfo sí lo recorren, y en C:\ son millones de archivos.
///
/// Cómo estaba queda en registros\permisos-originales.txt; «Puente.exe --restaurar-permisos» lo vuelve a poner.
/// </summary>
partial class Program
{
    /// <summary>DELETE, FILE_DELETE_CHILD, WRITE_DAC y WRITE_OWNER: lo que deja apartar o reemplazar lo de dentro.</summary>
    const int Peligro = 0x10000 | 0x40 | 0x40000 | 0x80000;

    static string Originales => Path.Combine(Layout.LogDir, "permisos-originales.txt");

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool SetFileSecurityW(string file, int info, byte[] sd);

    /// <summary>Los permisos genéricos pasados a los de archivo, para poder quitarles lo peligroso.</summary>
    static int SinGenericos(int m)
    {
        var r = m & 0x0FFFFFFF;
        if ((m & 0x10000000) != 0) r |= 0x1F01FF;   // GENERIC_ALL → FILE_ALL_ACCESS
        if ((m & 0x40000000) != 0) r |= 0x120116;   // GENERIC_WRITE
        if ((m & unchecked((int)0x80000000)) != 0) r |= 0x120089;   // GENERIC_READ
        if ((m & 0x20000000) != 0) r |= 0x1200A0;   // GENERIC_EXECUTE
        return r;
    }

    /// <summary>La lista de permisos arreglada, o null si no hay nada que arreglar o no se puede arreglar en esta carpeta
    /// (la regla viene heredada de más arriba). <paramref name="cuentas"/>: a quién se le quita.</summary>
    internal static RawAcl? PlanArriba(RawAcl dacl, out List<SecurityIdentifier> cuentas)
    {
        cuentas = [];
        var nueva = new RawAcl(dacl.Revision, dacl.Count + 4);
        foreach (var a in dacl)
        {
            if (a is CommonAce c && c.AceQualifier == AceQualifier.AccessAllowed && (c.AceFlags & AceFlags.InheritOnly) == 0
                && !StartupPolicy.Trusted(c.SecurityIdentifier) && (SinGenericos(c.AccessMask) & Peligro) != 0)
            {
                if (c.IsInherited) { cuentas.Clear(); return null; }
                if (!cuentas.Contains(c.SecurityIdentifier)) cuentas.Add(c.SecurityIdentifier);
                var hereda = c.AceFlags & (AceFlags.ObjectInherit | AceFlags.ContainerInherit | AceFlags.NoPropagateInherit);
                if ((hereda & (AceFlags.ObjectInherit | AceFlags.ContainerInherit)) != 0)
                    nueva.InsertAce(nueva.Count, new CommonAce(hereda | AceFlags.InheritOnly, AceQualifier.AccessAllowed, c.AccessMask, c.SecurityIdentifier, false, null));
                var aqui = SinGenericos(c.AccessMask) & ~Peligro;
                if (aqui != 0) nueva.InsertAce(nueva.Count, new CommonAce(AceFlags.None, AceQualifier.AccessAllowed, aqui, c.SecurityIdentifier, false, null));
            }
            else nueva.InsertAce(nueva.Count, a.Copy());
        }
        return cuentas.Count > 0 ? nueva : null;
    }

    static string Nombre(SecurityIdentifier s)
    {
        try { return s.Translate(typeof(NTAccount)).Value; } catch { return s.Value; }
    }

    static RawSecurityDescriptor LeerPermisos(string dir) =>
        new(new DirectoryInfo(dir).GetAccessControl(AccessControlSections.Access | AccessControlSections.Owner | AccessControlSections.Group).GetSecurityDescriptorBinaryForm(), 0);

    /// <summary>Escribe solo la lista de permisos de esa carpeta, sin tocar las de dentro.</summary>
    static void EscribirPermisos(string dir, RawSecurityDescriptor sd)
    {
        var b = new byte[sd.BinaryLength];
        sd.GetBinaryForm(b, 0);
        if (!SetFileSecurityW(dir, 4 /*DACL_SECURITY_INFORMATION*/, b)) throw new Win32Exception(Marshal.GetLastWin32Error());
    }

    /// <summary>Quita lo peligroso a esa carpeta y comprueba que quedó bien; si no, deja lo de antes. Devuelve cómo estaba
    /// (SDDL) o null si no había nada que se pudiera arreglar así.</summary>
    internal static string? ArreglarCarpeta(string dir, string guardarEn)
    {
        var antes = LeerPermisos(dir);
        if (antes.DiscretionaryAcl is not { } dacl || PlanArriba(dacl, out _) is not { } nueva) return null;
        var sddl = antes.GetSddlForm(AccessControlSections.Access);
        Directory.CreateDirectory(Path.GetDirectoryName(guardarEn)!);
        File.AppendAllText(guardarEn, $"{dir}\t{sddl}\t{DateTime.Now:yyyy-MM-dd HH:mm:ss}{Environment.NewLine}");
        EscribirPermisos(dir, new RawSecurityDescriptor(antes.ControlFlags, null, null, null, nueva));
        if (StartupPolicy.AclReason(new DirectoryInfo(dir).GetAccessControl(), StartupPolicy.AncestorMask) is { } sigue)
        {
            EscribirPermisos(dir, new RawSecurityDescriptor(sddl));
            throw new InvalidOperationException($"no pude arreglar los permisos de {dir}. ({sigue})");
        }
        return sddl;
    }

    /// <summary>Lo llama PrepareRoot cuando la revisión para por los permisos de una carpeta de arriba. Pregunta, arregla
    /// y devuelve true si ya no queda nada de eso. false: no era eso, no se puede arreglar así o el usuario dijo que no.</summary>
    static bool ArreglarArriba(string root)
    {
        for (var vuelta = 0; vuelta < 3; vuelta++)
        {
            if (StartupPolicy.ProtectionProblem(root) is not { } why || !why.StartsWith("unsafe-ancestor-acl ")) return vuelta > 0;
            var resto = why["unsafe-ancestor-acl ".Length..];
            var bar = resto.IndexOf(" | ");
            if (bar < 0 || !resto[(bar + 3)..].StartsWith("allow ")) return false;   // un dueño raro no lo cambia el instalador
            var dir = resto[..bar];
            if (LeerPermisos(dir).DiscretionaryAcl is not { } dacl || PlanArriba(dacl, out var cuentas) is null)
            { Log($"permisos de {dir}: no se pueden arreglar desde aquí ({why})"); return false; }
            var quien = string.Join(", ", cuentas.Select(Nombre));
            var (q, det) = PreguntaArriba(dir, quien);
            if (!Ask(q, det, "Arreglar y seguir"))
            { Log($"permisos de {dir}: el usuario no quiso arreglarlos"); return false; }
            var sddl = ArreglarCarpeta(dir, Originales);
            Log($"permisos de {dir} arreglados (a {quien} se le quitó borrar y renombrar ahí). Antes: {sddl}");
        }
        return false;
    }

    internal static (string, string) PreguntaArriba(string dir, string quien) => ($"¿Arreglo los permisos de {dir}?",
        $"En este PC, «{quien}» puede borrar o renombrar lo que hay en esa carpeta. Windows no viene así, y con eso se podrían cambiar los archivos de Vigia. "
        + "Solo se le quita eso a esa carpeta; lo que hay dentro sigue igual y se guarda cómo estaba.");

    /// <summary>--restaurar-permisos: vuelve a poner los permisos que el instalador cambió con «Arreglar y seguir».</summary>
    static int RestaurarPermisos()
    {
        if (!Native.IsAdmin) { Console.WriteLine("Hace falta una consola de administrador."); return 2; }
        if (!File.Exists(Originales)) { Console.WriteLine("No hay permisos guardados: el instalador no cambió ninguna carpeta."); return 0; }
        var hechos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        int fallos = 0;
        foreach (var linea in File.ReadAllLines(Originales))
        {
            var p = linea.Split('\t');
            if (p.Length < 2 || !hechos.Add(p[0])) continue;   // vale la primera copia: la de antes de cualquier arreglo
            try { EscribirPermisos(p[0], new RawSecurityDescriptor(p[1])); Console.WriteLine("Restaurado: " + p[0]); Log("permisos restaurados: " + p[0]); }
            catch (Exception e) { fallos++; Console.WriteLine($"No se pudo restaurar {p[0]}: {e.Message}"); }
        }
        if (fallos == 0) File.Move(Originales, Originales + $".restaurado-{DateTime.Now:yyyyMMdd-HHmmss}");
        return fallos == 0 ? 0 : 1;
    }

    /// <summary>Pruebas del plan sin tocar ninguna carpeta (no hace falta administrador).</summary>
    static void ArribaPlanTest(Action<bool, string> Case)
    {
        static RawSecurityDescriptor Sd(string s) => new(s);
        static string? Razon(RawSecurityDescriptor sd)
        {
            var b = new byte[sd.BinaryLength]; sd.GetBinaryForm(b, 0);
            var ds = new DirectorySecurity(); ds.SetSecurityDescriptorBinaryForm(b);
            return StartupPolicy.AclReason(ds, StartupPolicy.AncestorMask);
        }
        const string Base = "O:SYG:SYD:(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;0x1200a9;;;BU)";
        // C:\ de fábrica: «Usuarios autenticados» Modificar solo para lo de dentro y «crear carpetas» en C:\
        var fabrica = Sd(Base + "(A;OICIIO;SDGXGWGR;;;AU)(A;;LC;;;AU)");
        Case(Razon(fabrica) is null && PlanArriba(fabrica.DiscretionaryAcl!, out _) is null, "C:\\ de fábrica: pasa y no hay nada que arreglar");
        // el PC del reporte: Modificar para C:\ y lo de dentro en una sola regla
        var malo = Sd(Base + "(A;OICI;0x1301bf;;;AU)");
        Case(Razon(malo) is { } r0 && r0.Contains("allow"), "C:\\ con «Usuarios autenticados: Modificar» en C:\\ mismo: no pasa");
        var plan = PlanArriba(malo.DiscretionaryAcl!, out var cs);
        Case(plan is not null && cs.Count == 1 && cs[0].IsWellKnown(WellKnownSidType.AuthenticatedUserSid), "el plan sabe a quién quitárselo");
        if (plan is not null)
        {
            var hecho = new RawSecurityDescriptor(malo.ControlFlags, malo.Owner, malo.Group, null, plan);
            var s = hecho.GetSddlForm(AccessControlSections.Access);
            Case(Razon(hecho) is null, "arreglado: la revisión de Vigia pasa");
            Case(s.Contains("(A;OICIIO;0x1301bf;;;AU)"), "lo de dentro hereda lo mismo que antes: " + s);
            Case(s.Contains("(A;;0x1201bf;;;AU)"), "en C:\\ mismo sigue pudiendo crear y escribir, pero no borrar ni renombrar");
            Case(s.Contains("(A;OICI;FA;;;BA)") && s.Contains("(A;OICI;0x1200a9;;;BU)"), "lo demás queda igual");
        }
        var todo = PlanArriba(Sd(Base + "(A;OICI;GA;;;WD)").DiscretionaryAcl!, out _);
        Case(todo is not null && new RawSecurityDescriptor(malo.ControlFlags, malo.Owner, malo.Group, null, todo).GetSddlForm(AccessControlSections.Access) is var st
            && st.Contains("(A;OICIIO;GA;;;WD)") && !st.Contains(";;GA;;;WD"), "«Todos: control total» genérico también se parte bien");
        Case(PlanArriba(Sd(Base + "(A;OICIID;0x1301bf;;;AU)").DiscretionaryAcl!, out _) is null, "si la regla viene heredada de más arriba, no se toca aquí");
        var (pq, pd) = PreguntaArriba(@"C:\", @"NT AUTHORITY\Authenticated Users");
        var falta = L.SinTraducir(pq).Concat(L.SinTraducir(pd)).Concat(L.SinTraducir("Arreglar y seguir"))
            .Concat(L.SinTraducir("No se pudo abrir el navegador. Copié los detalles: pégalos en github.com/JcperezDev/vigia/issues."))
            .Concat(L.SinTraducir(@"No pude arreglar los permisos de C:\.")).ToList();
        Case(falta.Count == 0, "la pregunta, el botón y los avisos nuevos, traducidos" + (falta.Count > 0 ? " — falta " + falta[0] : ""));
    }

    /// <summary>Prueba real con administrador en una carpeta temporal: arreglar no toca lo de dentro y se puede deshacer.</summary>
    static void ArribaRealTest(Action<bool, string> Case, string tmp)
    {
        var arriba = Path.Combine(tmp, "arriba");
        var dentro = Path.Combine(arriba, "dentro");
        Directory.CreateDirectory(dentro);
        var guardar = Path.Combine(tmp, "originales.txt");
        // arriba: como el C:\ del reporte; dentro: una regla «heredada» que no cuadra con arriba. Si escribir arriba
        // recorriera lo de dentro (como Explorer o icacls), Windows la recalcularía y desaparecería.
        EscribirPermisos(arriba, new RawSecurityDescriptor("D:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(A;OICI;0x1301bf;;;AU)"));
        EscribirPermisos(dentro, new RawSecurityDescriptor("D:AI(A;OICIID;FA;;;BA)(A;OICIID;FA;;;SY)(A;OICIID;0x1301bf;;;AU)(A;ID;0x1200a9;;;BG)"));
        var dentroAntes = LeerPermisos(dentro).GetSddlForm(AccessControlSections.Access);
        Case(StartupPolicy.AclReason(new DirectoryInfo(arriba).GetAccessControl(), StartupPolicy.AncestorMask) is not null, "carpeta como la del reporte: no pasa");
        var sddl = ArreglarCarpeta(arriba, guardar);
        Case(sddl is not null && StartupPolicy.AclReason(new DirectoryInfo(arriba).GetAccessControl(), StartupPolicy.AncestorMask) is null, "Arreglar: ahora pasa");
        Case(LeerPermisos(dentro).GetSddlForm(AccessControlSections.Access) == dentroAntes, "lo de dentro no se tocó (no recorre el disco)");
        Case(File.Exists(guardar) && File.ReadAllText(guardar).Contains(sddl ?? "?"), "se guardó cómo estaba");
        EscribirPermisos(arriba, new RawSecurityDescriptor(sddl!));
        Case(LeerPermisos(arriba).GetSddlForm(AccessControlSections.Access) == sddl, "y se puede volver a como estaba");
        Case(ArreglarCarpeta(Path.Combine(tmp, "versiones"), guardar) is null, "una carpeta sin nada que arreglar no se toca");
    }
}
