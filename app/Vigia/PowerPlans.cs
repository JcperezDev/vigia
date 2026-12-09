using System.Runtime.InteropServices;
using System.Text.Json.Nodes;

namespace Vigia;

/// <summary>
/// Planes de energía de Windows: cuáles hay y cuál se usa. Cambiar de plan no crea, borra ni edita ninguno: solo elige
/// cuál usa Windows (lo mismo que el Panel de control). Antes se guarda en Copias cuál se usaba, y se vuelve desde ahí.
/// Con la protección «Batería y suspensión» encendida, Vigia no cambia el plan.
/// </summary>
public static class PowerPlans
{
    public record Plan(string Id, string Name, bool Active);
    public record State(Plan[] Plans, string? Blocked);
    public record Done(bool Ok, string Message);

    // las pruebas cambian estas tres para no tocar el plan real
    internal static Func<List<Plan>>? ListOverride;
    internal static Func<Guid?>? ActiveOverride;
    internal static Func<Guid, bool>? SetOverride;
    internal static Func<string?>? BlockedOverride;

    const uint AccessScheme = 16, NoMoreItems = 259;
    [DllImport("powrprof.dll")] static extern uint PowerEnumerate(IntPtr root, IntPtr scheme, IntPtr sub, uint access, uint index, byte[]? buf, ref uint size);
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr guid);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, ref Guid scheme);
    [DllImport("powrprof.dll", CharSet = CharSet.Unicode)] static extern uint PowerReadFriendlyName(IntPtr root, ref Guid scheme, IntPtr sub, IntPtr setting, byte[]? buf, ref uint size);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);

    static Guid? Active()
    {
        if (ActiveOverride is not null) return ActiveOverride();
        if (PowerGetActiveScheme(IntPtr.Zero, out var p) != 0) return null;
        try { return Marshal.PtrToStructure<Guid>(p); } finally { LocalFree(p); }
    }

    /// <summary>Solo el texto que se enseña: un plan «<marca> Gaming Power Plan» se lee «Gaming Power Plan». El plan
    /// (nombre en Windows, GUID y valores) no se toca.</summary>
    public static string Shown(string name)
    {
        const string G = "Gaming Power Plan";
        var t = name.Trim();
        return t.Length > G.Length && t.EndsWith(" " + G, StringComparison.OrdinalIgnoreCase) && !t[..^G.Length].Trim().Contains(' ') ? G : name;
    }

    static string NameOf(Guid g)
    {
        uint n = 0; PowerReadFriendlyName(IntPtr.Zero, ref g, IntPtr.Zero, IntPtr.Zero, null, ref n);
        if (n == 0) return g.ToString();
        var b = new byte[n];
        return PowerReadFriendlyName(IntPtr.Zero, ref g, IntPtr.Zero, IntPtr.Zero, b, ref n) == 0 && System.Text.Encoding.Unicode.GetString(b).TrimEnd('\0') is { Length: > 0 } s ? s : g.ToString();
    }

    static List<Plan> Real()
    {
        var act = Active();
        var list = new List<Plan>();
        for (uint i = 0; i < 64; i++)
        {
            var buf = new byte[16]; uint size = 16;
            var r = PowerEnumerate(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, AccessScheme, i, buf, ref size);
            if (r == NoMoreItems || r != 0) break;
            var g = new Guid(buf);
            list.Add(new Plan(g.ToString(), Shown(NameOf(g)), act == g));
        }
        return list;
    }

    static List<Plan> All() => ListOverride?.Invoke() ?? Real();
    static string? Blocked() => BlockedOverride is not null ? BlockedOverride() : Protections.Blocking(["laptop"]) is { } z ? $"Protegido por «{z}»: Vigia no cambia el plan de energía." : null;

    public static State Read()
    {
        try { return new State(All().ToArray(), Blocked()); }
        catch { return new State([], null); }
    }

    internal static bool Exists(Guid g) { try { return All().Any(p => Guid.TryParse(p.Id, out var x) && x == g); } catch { return false; } }

    static bool Set(Guid g) => SetOverride?.Invoke(g) ?? (PowerSetActiveScheme(IntPtr.Zero, ref g) == 0);

    /// <summary>Usar este plan. Guarda antes cuál se usaba; comprueba después que Windows lo cambió.</summary>
    public static Done Use(string id)
    {
        if (!Guid.TryParse(id, out var want)) return new(false, "Ese plan no existe.");
        if (Blocked() is { } why) return new(false, why);
        var plans = All();
        var target = plans.FirstOrDefault(p => Guid.TryParse(p.Id, out var x) && x == want);
        if (target is null) return new(false, "Ese plan ya no está en Windows.");
        if (Active() is not { } before) return new(false, "No pude leer qué plan usa Windows.");
        if (before == want) return new(true, $"Ya usabas «{target.Name}».");
        var prevName = plans.FirstOrDefault(p => Guid.TryParse(p.Id, out var x) && x == before)?.Name ?? before.ToString();
        if (Backups.Save("ajustes", $"Plan de energía: {target.Name}", [Backups.Item.Plan(before, $"Plan de energía «{prevName}»")]) is null)
            return new(false, "No pude guardar la copia, así que no cambié nada.");
        if (!Set(want) || Active() != want) return new(false, "Windows no dejó cambiar el plan de energía.");
        return new(true, $"Ahora usas «{target.Name}». El de antes («{prevName}») vuelve desde Copias.");
    }

    /// <summary>Desde Copias: volver a usar un plan que siga existiendo.</summary>
    internal static void Restore(JsonObject it)
    {
        if (!Guid.TryParse((string?)it["plan"], out var g) || !Exists(g)) throw new InvalidOperationException("ese plan de energía ya no está en Windows.");
        if (!Set(g)) throw new InvalidOperationException("Windows no dejó cambiar el plan de energía.");
    }

    /// <summary>Prueba real sin cambiar nada: vuelve a poner el plan que ya se usa, por el mismo camino que el botón.</summary>
    public static string LiveCheck()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        var plans = Real();
        var act = Active();
        Check(plans.Count > 0 && act is not null && plans.Count(p => p.Active) == 1, $"lectura: {plans.Count} planes, en uso «{plans.FirstOrDefault(p => p.Active)?.Name}»");
        foreach (var p in plans) log.Add($"     {(p.Active ? "*" : " ")} {p.Id} {p.Name}");
        if (act is { } a)
        {
            var g = a;
            Check(PowerSetActiveScheme(IntPtr.Zero, ref g) == 0 && Active() == a, "poner el mismo plan: Windows acepta y sigue igual");
        }
        return string.Join(Environment.NewLine, log) + Environment.NewLine;
    }

    public static string SelfTest()
    {
        var log = new List<string>();
        void Check(bool ok, string what) => log.Add($"{(ok ? "OK  " : "FAIL")} {what}");
        Check(Shown("Marca Gaming Power Plan") == "Gaming Power Plan" && Shown("Gaming Power Plan") == "Gaming Power Plan" && Shown("Alto rendimiento") == "Alto rendimiento"
              && Shown("Mi plan de casa Gaming Power Plan") == "Mi plan de casa Gaming Power Plan", "nombre visible: «<marca> Gaming Power Plan» se lee «Gaming Power Plan»; los demás igual");
        Guid a = new("381b4222-f694-41f0-9685-ff5bb260df2e"), b = new("8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"), c = new("de37035d-1db8-4e92-9997-c467a654b4db");
        Guid cur = b; var sets = new List<Guid>(); bool refuse = false; string? block = null;
        ListOverride = () => [new(a.ToString(), "Equilibrado", cur == a), new(b.ToString(), "Alto rendimiento", cur == b), new(c.ToString(), "Otro plan", cur == c)];
        ActiveOverride = () => cur;
        SetOverride = g => { sets.Add(g); if (refuse) return true; cur = g; return true; };
        BlockedOverride = () => block;
        try
        {
            var s = Read();
            Check(s.Plans.Length == 3 && s.Plans.Count(p => p.Active) == 1 && s.Plans.First(p => p.Active).Id == b.ToString() && s.Blocked is null, "lista: tres planes, uno en uso");
            var before = Backups.List().Count;
            var r = Use(a.ToString());
            var saved = Backups.List();
            Check(r.Ok && cur == a && saved.Count == before + 1, $"usar otro plan: cambia y deja una copia ({r.Message})");
            Check(r.Message.Contains("Alto rendimiento") && r.Message.Contains("Copias"), "el mensaje dice cuál vuelve desde Copias");
            Check(Use(a.ToString()) is { Ok: true } same && same.Message.StartsWith("Ya usabas") && Backups.List().Count == before + 1, "el mismo plan: no cambia ni guarda copia");
            Check(!Use(Guid.NewGuid().ToString()).Ok && !Use("x; calc").Ok && cur == a, "un plan que no existe o un id raro se rechaza");
            static bool Ok(JsonObject it) => BackupGuard.Check(new JsonObject { ["items"] = new JsonArray(it) }, false).Count == 0;
            Check(Ok(Backups.Item.Plan(b, "x")) && !Ok(Backups.Item.Plan(Guid.NewGuid(), "x")) && !Ok(new JsonObject { ["t"] = "plan", ["plan"] = "x; calc", ["label"] = "x" }), "copias: solo se repone un plan que existe");
            Restore(Backups.Item.Plan(b, "x"));
            Check(cur == b, "deshacer desde la copia vuelve al plan de antes");
            refuse = true;
            Check(!Use(c.ToString()).Ok, "si Windows no cambia de plan, se dice (no se da por hecho)");
            refuse = false; cur = b;
            block = "Protegido por «Batería y suspensión»: Vigia no cambia el plan de energía.";
            var n = sets.Count;
            Check(!Use(a.ToString()).Ok && sets.Count == n && cur == b && Read().Blocked is not null, "con la protección de portátil no se cambia");
        }
        catch (Exception e) { Check(false, "planes: " + e.Message); }
        finally { ListOverride = null; ActiveOverride = null; SetOverride = null; BlockedOverride = null; }
        try { Check(Real().Count > 0, "lectura real de los planes (sin cambiar nada)"); } catch (Exception e) { Check(false, "lectura real: " + e.Message); }
        return string.Join(Environment.NewLine, log) + Environment.NewLine;
    }
}
