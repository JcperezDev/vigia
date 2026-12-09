using System.Runtime.InteropServices;

namespace Vigia;

/// <summary>
/// Reloj de Windows más fino mientras Vigia está abierta (ajuste «Reloj de Windows a 0,5 ms»).
/// Desde Windows 10 2004 cada programa pide su resolución y Windows da a los que piden la más fina que haya pedido
/// cualquiera; los juegos casi siempre piden la suya, así que reciben la de Vigia. No toca el registro ni pide permisos.
/// Windows 11 ignora lo que pide una ventana minimizada o tapada: por eso se le dice que la respete igual.
/// Con batería se suelta (gasta energía). No es una promesa de FPS: no se ha medido aquí.
/// </summary>
public static class TimerRes
{
    [DllImport("ntdll.dll")] static extern int NtQueryTimerResolution(out uint min, out uint max, out uint current);
    [DllImport("ntdll.dll")] static extern int NtSetTimerResolution(uint desired, bool set, out uint current);
    [DllImport("kernel32.dll")] static extern bool SetProcessInformation(IntPtr proc, int cls, ref PowerThrottling info, int size);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();

    [StructLayout(LayoutKind.Sequential)]
    struct PowerThrottling { public uint Version, ControlMask, StateMask; }
    const int ProcessPowerThrottling = 4;
    const uint IgnoreTimerResolution = 0x4;

    static bool _held;
    static uint _asked;

    /// <summary>Lo que se pide: 0,5 ms, o lo más fino que admita el equipo si no llega (en unidades de 100 ns).</summary>
    internal static uint Target(uint finest) => finest == 0 ? 5000 : Math.Max(5000u, finest);

    /// <summary>Encender o soltar según el ajuste y la batería. Se puede llamar a menudo: solo actúa si cambia algo.</summary>
    public static void Sync(bool wanted)
    {
        var on = wanted && !OnBattery();
        if (on == _held) return;
        try
        {
            if (on)
            {
                var pt = new PowerThrottling { Version = 1, ControlMask = IgnoreTimerResolution, StateMask = 0 };
                SetProcessInformation(GetCurrentProcess(), ProcessPowerThrottling, ref pt, Marshal.SizeOf<PowerThrottling>());
                NtQueryTimerResolution(out _, out var finest, out _);
                _asked = Target(finest);
                _held = NtSetTimerResolution(_asked, true, out _) == 0;
            }
            else
            {
                NtSetTimerResolution(_asked, false, out _);
                _held = false;
            }
        }
        catch { _held = false; }
    }

    /// <summary>Para la pantalla: si está pedido, y el reloj que tiene Windows ahora mismo (ms).</summary>
    public static object Status()
    {
        double? now = null;
        try { if (NtQueryTimerResolution(out _, out _, out var cur) == 0) now = cur / 10000.0; } catch { }
        return new { held = _held, nowMs = now, battery = OnBattery() };
    }

    static bool OnBattery()
    {
        if (Environment.GetEnvironmentVariable("VIGIA_FAKE_BATTERY") == "1") return true;
        return GetSystemPowerStatus(out var s) && s.AcLine == 0 && s.BatteryFlag != 128 && s.BatteryFlag != 255;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PowerStatus { public byte AcLine, BatteryFlag, BatteryPercent, SystemStatusFlag; public int LifeTime, FullLifeTime; }
    [DllImport("kernel32.dll")] static extern bool GetSystemPowerStatus(out PowerStatus s);

    public static string SelfTest()
    {
        var o = new List<string>();
        void Check(bool ok, string what) => o.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(Target(5000) == 5000 && Target(4882) == 5000 && Target(0) == 5000, "reloj: se pide 0,5 ms aunque el equipo admita algo más fino");
        Check(Target(10000) == 10000, "reloj: si el equipo no llega a 0,5 ms, lo más fino que admita");
        Check(new Settings().TimerRes, "reloj: encendido al instalar");
        return string.Join(Environment.NewLine, o);
    }
}
