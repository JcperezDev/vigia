using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Vigia;

/// <summary>
/// Espera a que termine un instalador entero, no solo el archivo que se abrió. Muchos paquetes (el de chipset de AMD,
/// por ejemplo) son un extractor: se descomprimen, abren el instalador de verdad y se cierran en segundos. Esperar solo
/// a ese primer proceso hacía que Vigia dijera «se cerró sin cambiar la versión» con la ventana del instalador abierta.
/// Aquí se sigue el árbol: el proceso abierto y todo lo que cuelga de él (hijos, nietos…), aunque el padre ya haya
/// salido. Solo lee la lista de procesos de Windows; no abre, cierra ni toca ningún proceso.
/// </summary>
static class InstallerWait
{
    /// <summary>Un proceso visto en una foto de la lista: id, id del padre y cuándo arrancó (null si Windows no lo dice).</summary>
    internal readonly record struct Proc(int Pid, int Parent, long? Created);

    /// <summary>
    /// Lo seguido hasta ahora. Un proceso cuenta como del instalador si su padre es uno seguido y arrancó después que él
    /// (así un id reutilizado por Windows para otro programa no se cuela). Devuelve si queda alguno vivo.
    /// </summary>
    internal static bool Step(Dictionary<int, long?> tracked, IReadOnlyList<Proc> snap)
    {
        bool added;
        do
        {
            added = false;
            foreach (var p in snap)
            {
                if (tracked.ContainsKey(p.Pid) || !tracked.TryGetValue(p.Parent, out var pc)) continue;
                if (pc is long parentStart && p.Created is long start && start < parentStart) continue;   // padre con id reciclado
                // si el id del padre lo tiene ahora otro proceso vivo, solo valen los hijos nacidos antes que ese otro
                var reused = snap.FirstOrDefault(q => q.Pid == p.Parent && q.Created != pc && pc is not null);
                if (reused.Pid != 0 && reused.Created is long rs && p.Created is long ps && ps >= rs) continue;
                tracked[p.Pid] = p.Created; added = true;
            }
        } while (added);
        return snap.Any(p => tracked.TryGetValue(p.Pid, out var c) && (c is null || p.Created is null || c == p.Created));
    }

    /// <summary>Espera a que se cierren el proceso y todo lo que abrió. Tope de seguridad: 6 horas.</summary>
    public static async Task TreeAsync(Process root, CancellationToken ct = default)
    {
        int pid; long? start;
        try { pid = root.Id; } catch { return; }
        // la hora sale del propio proceso abierto (vale aunque el extractor ya se haya cerrado); si no, de la lista
        try { start = root.StartTime.ToFileTime(); } catch { start = CreatedOf(pid); }
        var tracked = new Dictionary<int, long?> { [pid] = start };
        var until = DateTime.UtcNow.AddHours(6);
        while (DateTime.UtcNow < until && !ct.IsCancellationRequested)
        {
            if (!Step(tracked, Snapshot())) return;
            try { await Task.Delay(500, ct); } catch (OperationCanceledException) { return; }
        }
    }

    /// <summary>Foto de la lista de procesos de Windows (ToolHelp): id, padre y hora de arranque.</summary>
    internal static List<Proc> Snapshot()
    {
        var list = new List<Proc>();
        var snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return list;
        try
        {
            var e = new PROCESSENTRY32W { dwSize = (uint)Marshal.SizeOf<PROCESSENTRY32W>() };
            for (var ok = Process32FirstW(snap, ref e); ok; ok = Process32NextW(snap, ref e))
                list.Add(new((int)e.th32ProcessID, (int)e.th32ParentProcessID, CreatedOf((int)e.th32ProcessID)));
        }
        finally { CloseHandle(snap); }
        return list;
    }

    static long? CreatedOf(int pid)
    {
        if (pid <= 4) return null;
        var h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, (uint)pid);   // solo consulta; funciona también con procesos elevados
        if (h == IntPtr.Zero) return null;
        try { return GetProcessTimes(h, out var c, out _, out _, out _) ? c : null; }
        finally { CloseHandle(h); }
    }

    const uint TH32CS_SNAPPROCESS = 0x2, PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct PROCESSENTRY32W
    {
        public uint dwSize, cntUsage, th32ProcessID; public IntPtr th32DefaultHeapID; public uint th32ModuleID, cntThreads, th32ParentProcessID;
        public int pcPriClassBase; public uint dwFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile;
    }

    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr snap, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr snap, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr h, out long created, out long exited, out long kernel, out long user);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

    // ------------------------------------------------------------------ autotest (no abre ningún programa)
    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        // el caso del chipset de AMD: el extractor (100) abre el instalador (200) y se cierra
        var t = new Dictionary<int, long?> { [100] = 1000 };
        Check(Step(t, [new(100, 4, 1000)]), "con el extractor abierto: sigue esperando");
        Check(Step(t, [new(100, 4, 1000), new(200, 100, 1010)]) && t.ContainsKey(200), "el instalador que abre el extractor también se sigue");
        Check(Step(t, [new(200, 100, 1010)]), "el extractor se cerró pero el instalador sigue abierto: sigue esperando (antes avisaba «se cerró»)");
        Check(Step(t, [new(300, 200, 1020)]) && t.ContainsKey(300), "un nieto (p. ej. el que instala cada driver) también cuenta");
        Check(!Step(t, [new(999, 4, 5)]), "cerrados todos: termina");
        // nada ajeno se cuela
        var u = new Dictionary<int, long?> { [100] = 1000 };
        Check(!Step(u, [new(500, 4, 900), new(600, 500, 1100)]) && !u.ContainsKey(600), "un programa que no cuelga del instalador no hace esperar");
        Check(!Step(u, [new(100, 4, 2000)]), "otro programa con el mismo id que el extractor ya cerrado: no cuenta");
        Check(!Step(u, [new(100, 4, 2000), new(700, 100, 2010)]) && !u.ContainsKey(700), "ni los hijos de ese otro programa");
        var v = new Dictionary<int, long?> { [100] = 1000 };
        Check(!Step(v, [new(800, 100, 900)]) && !v.ContainsKey(800), "un hijo nacido antes que el padre (id reciclado) no cuenta");
        // la foto real de Windows trae a este mismo proceso con su padre
        var me = Environment.ProcessId; var snap = Snapshot();
        Check(snap.Count > 10 && snap.Any(p => p.Pid == me && p.Created is not null), "foto real de la lista de procesos: se ve Vigia con su hora de arranque");
        var w = new Dictionary<int, long?> { [me] = snap.First(p => p.Pid == me).Created };
        Check(Step(w, snap), "foto real: Vigia sigue vivo, así que esperaría");
        return string.Join(Environment.NewLine, log);
    }
}
