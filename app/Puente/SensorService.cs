using System.ComponentModel;
using System.Runtime.InteropServices;

namespace Puente;

// «Sensores de Vigia»: servicio de solo lectura (Vigia.exe --sensor-service, como SYSTEM) que publica los grados del
// procesador para que Vigia los vea sin correr como administrador. Lo instala y lo quita solo Puente (ya elevado);
// apunta siempre a la versión activa bajo Archivos de programa, que solo SYSTEM y Administradores pueden cambiar.
//
// Se habla directamente con el Administrador de servicios de Windows (advapi32), como cualquier instalador, y no con
// «sc.exe create … start= auto obj= LocalSystem» y decenas de «sc query» en bucle: esa ristra de sc.exe lanzados por un
// programa sin firma es un patrón que los antivirus por comportamiento vigilan como persistencia (sospecha principal de
// la alerta Behavior:Win32/Persistence.A!ml del 1-nov-2026; Microsoft no publica el motivo exacto).
static partial class Program
{
    const string SensorSvc = "VigiaSensores";

    internal static class Scm
    {
        const uint SC_MANAGER_CONNECT = 0x0001, SC_MANAGER_CREATE_SERVICE = 0x0002;
        const uint SERVICE_CHANGE_CONFIG = 0x0002, SERVICE_QUERY_STATUS = 0x0004, SERVICE_START = 0x0010, SERVICE_STOP = 0x0020, DELETE = 0x00010000;
        const uint SERVICE_WIN32_OWN_PROCESS = 0x10, SERVICE_AUTO_START = 2, SERVICE_ERROR_NORMAL = 1;
        const uint SERVICE_CONTROL_STOP = 1, SERVICE_CONFIG_DESCRIPTION = 1, SERVICE_CONFIG_FAILURE_ACTIONS = 2, SC_ACTION_RESTART = 1;
        /// <summary>El servicio de los sensores; la prueba de administrador (--svc-test) usa otro nombre para no tocar el de verdad.</summary>
        internal static string Name = SensorSvc;
        const int ERROR_SERVICE_DOES_NOT_EXIST = 1060, ERROR_SERVICE_ALREADY_RUNNING = 1056, ERROR_SERVICE_NOT_ACTIVE = 1062;

        [StructLayout(LayoutKind.Sequential)]
        struct ServiceStatus { public uint Type, State, Accepted, Win32Exit, SpecificExit, CheckPoint, WaitHint; }
        [StructLayout(LayoutKind.Sequential)]
        struct Description { public IntPtr Text; }
        [StructLayout(LayoutKind.Sequential)]
        struct ScAction { public uint Type, Delay; }
        [StructLayout(LayoutKind.Sequential)]
        struct FailureActions { public uint ResetPeriod; public IntPtr RebootMsg, Command; public uint Count; public IntPtr Actions; }

        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenSCManagerW(string? machine, string? db, uint access);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr OpenServiceW(IntPtr scm, string name, uint access);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        static extern IntPtr CreateServiceW(IntPtr scm, string name, string display, uint access, uint type, uint start, uint error, string bin,
            string? group, IntPtr tag, string? deps, string? user, string? pwd);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        static extern bool ChangeServiceConfigW(IntPtr svc, uint type, uint start, uint error, string? bin, string? group, IntPtr tag, string? deps,
            string? user, string? pwd, string? display);
        [DllImport("advapi32.dll", SetLastError = true, EntryPoint = "ChangeServiceConfig2W")] static extern bool SetDescription(IntPtr svc, uint level, ref Description info);
        [DllImport("advapi32.dll", SetLastError = true, EntryPoint = "ChangeServiceConfig2W")] static extern bool SetFailure(IntPtr svc, uint level, ref FailureActions info);
        [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool StartServiceW(IntPtr svc, uint argc, IntPtr argv);
        [DllImport("advapi32.dll", SetLastError = true)] static extern bool ControlService(IntPtr svc, uint control, out ServiceStatus status);
        [DllImport("advapi32.dll", SetLastError = true)] static extern bool QueryServiceStatus(IntPtr svc, out ServiceStatus status);
        [DllImport("advapi32.dll", SetLastError = true)] static extern bool DeleteService(IntPtr svc);
        [DllImport("advapi32.dll")] static extern bool CloseServiceHandle(IntPtr h);

        sealed class Handle(IntPtr h) : IDisposable
        {
            public readonly IntPtr H = h;
            public void Dispose() { if (H != IntPtr.Zero) CloseServiceHandle(H); }
        }

        static Handle Manager(uint access)
        {
            var h = OpenSCManagerW(null, null, access);
            if (h == IntPtr.Zero) throw new Win32Exception();
            return new(h);
        }

        /// <summary>El servicio abierto con esos permisos, o null si no existe.</summary>
        static Handle? Open(uint access)
        {
            using var m = Manager(SC_MANAGER_CONNECT);
            var h = OpenServiceW(m.H, Name, access);
            if (h != IntPtr.Zero) return new(h);
            var err = Marshal.GetLastWin32Error();
            if (err == ERROR_SERVICE_DOES_NOT_EXIST) return null;
            throw new Win32Exception(err);
        }

        public static bool Exists() { using var s = Open(SERVICE_QUERY_STATUS); return s is not null; }

        /// <summary>1 parado, 2 arrancando, 3 parándose, 4 en marcha…; 0 si no existe o no se pudo leer.</summary>
        public static int State()
        {
            using var s = Open(SERVICE_QUERY_STATUS);
            return s is not null && QueryServiceStatus(s.H, out var st) ? (int)st.State : 0;
        }

        public static void Stop()
        {
            using var s = Open(SERVICE_STOP);
            if (s is null) return;
            if (!ControlService(s.H, SERVICE_CONTROL_STOP, out _) && Marshal.GetLastWin32Error() is var e && e != ERROR_SERVICE_NOT_ACTIVE) throw new Win32Exception(e);
        }

        public static void Start()
        {
            using var s = Open(SERVICE_START);
            if (s is null) return;
            if (!StartServiceW(s.H, 0, IntPtr.Zero) && Marshal.GetLastWin32Error() is var e && e != ERROR_SERVICE_ALREADY_RUNNING) throw new Win32Exception(e);
        }

        /// <summary>Crea el servicio o lo reapunta: arranque automático, cuenta del sistema, descripción y reinicio si se cae.</summary>
        public static void Register(string bin, string display, string description)
        {
            // SERVICE_START hace falta para poner «reiniciar si se cae» (SC_ACTION_RESTART); sin él Windows lo niega.
            var existing = Open(SERVICE_CHANGE_CONFIG | SERVICE_START | SERVICE_QUERY_STATUS);
            Handle svc;
            if (existing is not null)
            {
                svc = existing;
                if (!ChangeServiceConfigW(svc.H, SERVICE_WIN32_OWN_PROCESS, SERVICE_AUTO_START, SERVICE_ERROR_NORMAL, bin, null, IntPtr.Zero, null,
                        "LocalSystem", null, display))
                { var e = new Win32Exception(); svc.Dispose(); throw e; }
            }
            else
            {
                using var m = Manager(SC_MANAGER_CONNECT | SC_MANAGER_CREATE_SERVICE);
                var h = CreateServiceW(m.H, Name, display, SERVICE_CHANGE_CONFIG | SERVICE_START | SERVICE_QUERY_STATUS, SERVICE_WIN32_OWN_PROCESS,
                    SERVICE_AUTO_START, SERVICE_ERROR_NORMAL, bin, null, IntPtr.Zero, null, null /* null = LocalSystem */, null);
                if (h == IntPtr.Zero) throw new Win32Exception();
                svc = new(h);
            }
            using (svc)
            {
                var text = Marshal.StringToHGlobalUni(description);
                try { var d = new Description { Text = text }; if (!SetDescription(svc.H, SERVICE_CONFIG_DESCRIPTION, ref d)) throw new Win32Exception(); }
                finally { Marshal.FreeHGlobal(text); }
                // si se cae, vuelve a los 60 s (dos veces); tras un día sin fallos el contador se reinicia
                var acts = new[] { new ScAction { Type = SC_ACTION_RESTART, Delay = 60_000 }, new ScAction { Type = SC_ACTION_RESTART, Delay = 60_000 }, new ScAction() };
                var pin = GCHandle.Alloc(acts, GCHandleType.Pinned);
                try
                {
                    var f = new FailureActions { ResetPeriod = 86_400, Count = (uint)acts.Length, Actions = pin.AddrOfPinnedObject() };
                    if (!SetFailure(svc.H, SERVICE_CONFIG_FAILURE_ACTIONS, ref f)) throw new Win32Exception();
                }
                finally { pin.Free(); }
            }
        }

        public static void Delete()
        {
            using var s = Open(DELETE);
            if (s is not null && !DeleteService(s.H)) throw new Win32Exception();
        }
    }

    static bool SensorSvcExists() => Scm.Exists();

    /// <summary>Para el servicio y espera a verlo parado (hasta 10 s). true si no existe o quedó parado.</summary>
    static bool StopSensors()
    {
        if (Layout.Test) return true;
        try
        {
            if (Scm.State() is 0 or 1) return true;
            Scm.Stop();
            for (var i = 0; i < 40; i++)
            {
                if (Scm.State() is 0 or 1) return true;
                Thread.Sleep(250);
            }
            Log("sensores: el servicio no se paró a tiempo");
            return false;
        }
        catch (Exception e) { Log("sensores: parar: " + e.Message); return false; }
    }

    static void StartSensors()
    {
        if (Layout.Test) return;
        try { Scm.Start(); } catch { }
    }

    /// <summary>Registra (o reapunta) el servicio a la versión activa y lo arranca. Nunca deja apuntando a otra carpeta.</summary>
    static void InstallSensors(string exe)
    {
        if (Layout.Test) return;
        try
        {
            if (!Layout.Under(exe, Layout.Root)) { Log("sensores: servicio rechazado, la ruta no es la instalación protegida"); return; }
            var bin = $"\"{exe}\" --sensor-service";
            // si la copia anterior sigue corriendo, cambiar la ruta no la cambia a ella: mejor no tocar y avisar
            if (!StopSensors()) { Log("sensores: no se reapuntó el servicio porque no se paró; usar Reparar"); return; }
            try { Scm.Register(bin, "Sensores de Vigia", "Lee la temperatura del procesador para Vigia mientras Vigia está abierta. Solo lectura; no recibe órdenes."); }
            catch (Win32Exception e) { Log($"sensores: registrar servicio falló ({e.NativeErrorCode})"); return; }
            Scm.Start();
            // «activo» solo si Windows lo ve en marcha: el servicio avisa RUNNING cuando ya puede publicar
            var running = false;
            for (var i = 0; i < 40 && !running; i++) { running = Scm.State() == 4; if (!running) Thread.Sleep(250); }
            Log(running ? "sensores: servicio activo" : "sensores: el servicio no arrancó; usar Reparar");
        }
        catch (Exception e) { Log("sensores: servicio: " + e.Message); }
    }

    static void RemoveSensors()
    {
        if (Layout.Test) return;
        try
        {
            if (!SensorSvcExists()) return;
            StopSensors();
            try { Scm.Delete(); Log("sensores: servicio quitado"); }
            catch (Win32Exception e) { Log($"sensores: quitar servicio falló ({e.NativeErrorCode})"); }
        }
        catch (Exception e) { Log("sensores: quitar: " + e.Message); }
    }

#if PUENTE_TEST
    /// <summary>Prueba de administrador: el registro del servicio con advapi32 deja lo mismo que dejaba sc.exe.</summary>
    static int SvcTest(string name, string exe, string exe2)
    {
        if (!name.StartsWith("VigiaPrueba", StringComparison.Ordinal)) { Console.WriteLine("nombre de prueba no válido"); return 2; }
        Scm.Name = name;
        try
        {
            Console.WriteLine("existe-antes " + Scm.Exists());
            Scm.Register($"\"{exe}\" --sensor-service", "Prueba de Vigia", "Descripción de prueba: solo lectura.");
            Console.WriteLine("creado " + Scm.Exists() + " estado " + Scm.State());
            Scm.Register($"\"{exe2}\" --sensor-service", "Prueba de Vigia 2", "Descripción de prueba 2.");
            Console.WriteLine("reapuntado " + Scm.State());
            return 0;
        }
        catch (Exception e) { Console.WriteLine("error " + e.Message); return 1; }
    }

    static int SvcTestDelete(string name)
    {
        Scm.Name = name;
        try { Scm.Delete(); Console.WriteLine("quitado " + !Scm.Exists()); return 0; } catch (Exception e) { Console.WriteLine("error " + e.Message); return 1; }
    }
#endif
}
