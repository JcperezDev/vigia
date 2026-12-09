using Microsoft.Win32;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;

namespace VigiaStartup;

/// <summary>Production entrypoints: only an elevated interactive owner and the real protected Program Files tree.</summary>
internal static class SecureStartup
{
    internal static bool Configured(string exe)
    {
        try { using var s = StartupStore.Open(exe); var t = s.Read(); return t is not null && StartupPolicy.Owned(t, s.Sid, s.ProgramFiles); }
        catch { return false; }
    }
    internal static void Set(string exe, bool on) { using var s = StartupStore.Open(exe); StartupTransition.Set(s, on, exe, s.Sid, s.ProgramFiles, s.LegacyDir); }
    internal static void Migrate(string exe) { using var s = StartupStore.Open(exe); StartupTransition.Migrate(s, exe, s.Sid, s.ProgramFiles, s.LegacyDir, s.IsUpgrade); }
    internal static void Remove() { using var s = StartupStore.OpenForRemoval(); StartupTransition.Remove(s, "", s.Sid, s.ProgramFiles, s.LegacyDir); }
    internal static bool Enabled(string exe)
    {
        try { using var s = StartupStore.Open(exe); var t = s.Read(); return t is not null && StartupPolicy.Owned(t, s.Sid, s.ProgramFiles) && StartupPolicy.Enabled(t.Xml); }
        catch { return false; }
    }
}

internal sealed class StartupStore : IStartupStore, IDisposable
{
    internal string Sid { get; }
    internal string ProgramFiles { get; }
    internal string? LegacyDir { get; }
    readonly string exe, name, root;
    readonly bool removing;
    readonly TaskSchedulerNative scheduler;
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string LegacyName = @"\Vigia\Iniciar Vigia";
    StartupStore(string exe, bool removing = false)
    {
        this.removing = removing;
        this.exe = exe;
        ProgramFiles = TaskSchedulerNative.KnownFolder(new("905e63b6-c1bf-494e-b29c-65b732d3d21a")); // FOLDERID_ProgramFiles, not environment
        root = Path.Combine(ProgramFiles, "Vigia");
        Sid = TaskSchedulerNative.InteractiveOwner() ?? throw new InvalidOperationException("interactive-owner-required");
        name = StartupPolicy.TaskName(Sid);
        var local = TaskSchedulerNative.KnownFolder(new("F1B32785-6FBA-4FCF-9D55-7B8E7F157091"));
        LegacyDir = Path.Combine(local, "Programs", "Vigia");
        Guard();
        scheduler = new TaskSchedulerNative();
    }
    internal static StartupStore Open(string exe) => new(exe);
    internal static StartupStore OpenForRemoval() => new("", removing: true);
    internal bool IsUpgrade
    {
        get
        {
            using var state = System.Text.Json.JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "estado.json")));
            var o = state.RootElement;
            return o.TryGetProperty("previous", out var p) && p.ValueKind == System.Text.Json.JsonValueKind.String
                || o.TryGetProperty("legacy", out var l) && l.ValueKind == System.Text.Json.JsonValueKind.String;
        }
    }
    void Guard()
    {
        using var id = WindowsIdentity.GetCurrent();
        if (!new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator) || id.User?.Value != Sid
            || TaskSchedulerNative.InteractiveOwner() != Sid) throw new InvalidOperationException("interactive-owner-required");
        if (removing) return; // deletion executes no code; validate task ownership even when installed files are damaged/missing
        if (!StartupPolicy.PathAllowed(exe, ProgramFiles) || !File.Exists(exe) || StartupPolicy.ProtectionProblem(root) is not null)
            throw new InvalidOperationException("protected-production-install-required");
        var stateFile = new FileInfo(Path.Combine(root, "estado.json"));
        if (!stateFile.Exists || stateFile.Length > 65536) throw new InvalidOperationException("active-install-required");
        using var state = System.Text.Json.JsonDocument.Parse(File.ReadAllText(stateFile.FullName));
        if (!state.RootElement.TryGetProperty("current", out var current) || current.GetString() != Path.GetFileName(Path.GetDirectoryName(exe)))
            throw new InvalidOperationException("active-install-required");
    }
    public TaskSnapshot? Read() => scheduler.Read(name);
    public string? ReadRun() { using var k = Registry.CurrentUser.OpenSubKey(RunKey); return k?.GetValue("Vigia", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string; }
    public string? ReadLegacy() => scheduler.Read(LegacyName)?.Xml;
    public string? AccountName { get { using var id = WindowsIdentity.GetCurrent(); return id.Name; } }
    public bool RunEnabled()
    {
        using var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run");
        return k?.GetValue("Vigia") is not byte[] bytes || bytes.Length == 0 || bytes[0] is 2 or 6;
    }
    public void Put(TaskSnapshot task)
    {
        if (removing) throw new InvalidOperationException("removal-cannot-register-task");
        Guard();
        if (!StartupPolicy.Owned(task, Sid, ProgramFiles)) throw new InvalidOperationException("invalid-new-task");
        var old = Read();
        if (old is not null && !StartupPolicy.Owned(old, Sid, ProgramFiles)) throw new InvalidOperationException("unowned-startup-task");
        scheduler.Put(name, task, Sid, create: old is null); // create-only defeats a name collision between read/register
    }
    public void Delete()
    {
        Guard(); var t = Read(); if (t is null) return;
        if (!StartupPolicy.Owned(t, Sid, ProgramFiles)) throw new InvalidOperationException("unowned-startup-task");
        scheduler.Delete(name);
        if (Read() is not null) throw new InvalidOperationException("startup-delete-not-verified");
    }
    public void DeleteCreated()
    {
        // Only reachable from StartupTransition rollback right after a create-only Put of this exact name succeeded.
        Guard();
        if (Read() is null) return;
        scheduler.Delete(name);
        if (Read() is not null) throw new InvalidOperationException("startup-delete-not-verified");
    }
    public void DeleteRun()
    {
        Guard();
        using var k = Registry.CurrentUser.OpenSubKey(RunKey, true);
        if (StartupPolicy.RunOwned(k?.GetValue("Vigia", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string, ProgramFiles, LegacyDir)) k!.DeleteValue("Vigia", false);
        if (StartupPolicy.RunOwned(ReadRun(), ProgramFiles, LegacyDir)) throw new InvalidOperationException("run-delete-not-verified");
    }
    public void DeleteLegacy()
    {
        Guard();
        // Historical task may point at an unsafe old path; inspect ONLY, never execute or restore it.
        if (!StartupPolicy.LegacyOwned(ReadLegacy(), Sid, ProgramFiles, LegacyDir, AccountName)) return;
        scheduler.Delete(LegacyName);
        if (ReadLegacy() is not null) throw new InvalidOperationException("legacy-delete-not-verified");
    }
    public void Dispose() => scheduler.Dispose();
}

/// <summary>
/// Native Task Scheduler 2 COM vtables: works with trimming, no dynamic/RCWs/shell process.
/// Slots/signatures from Microsoft taskschd.h (ITaskService, ITaskFolder, IRegisteredTask).
/// Only local Connect(VT_EMPTY); no passwords, SYSTEM principal, task Run, or arbitrary action.
/// </summary>
internal sealed unsafe class TaskSchedulerNative : IDisposable
{
    [StructLayout(LayoutKind.Explicit, Size = 24)] struct Variant
    {
        [FieldOffset(0)] internal ushort Type;
        [FieldOffset(8)] internal IntPtr Pointer;
        internal static Variant String(string value) => new() { Type = 8, Pointer = Marshal.StringToBSTR(value) };
        internal void Free() { if (Pointer != IntPtr.Zero) Marshal.FreeBSTR(Pointer); }
    }
    [DllImport("ole32.dll")] static extern int CoInitializeEx(IntPtr reserved, uint flags);
    [DllImport("ole32.dll")] static extern void CoUninitialize();
    [DllImport("ole32.dll")] static extern int CoCreateInstance(ref Guid clsid, IntPtr outer, uint ctx, ref Guid iid, out IntPtr obj);
    [DllImport("shell32.dll")] static extern int SHGetKnownFolderPath(ref Guid id, uint flags, IntPtr token, out IntPtr path);
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
    IntPtr service, folder;
    readonly bool initialized;
    static IntPtr Slot(IntPtr obj, int n) => (*(IntPtr**)obj)[n];
    static void Hr(int hr) { if (hr < 0) Marshal.ThrowExceptionForHR(hr); }
    static void Release(IntPtr obj) { if (obj != IntPtr.Zero) ((delegate* unmanaged[Stdcall]<IntPtr, uint>)Slot(obj, 2))(obj); }
    internal static string KnownFolder(Guid guid)
    {
        Hr(SHGetKnownFolderPath(ref guid, 0, IntPtr.Zero, out var p));
        try { return Marshal.PtrToStringUni(p) ?? throw new InvalidOperationException("known-folder-missing"); } finally { Marshal.FreeCoTaskMem(p); }
    }
    internal static string? InteractiveOwner()
    {
        // A session-0 installer cannot silently attach an elevated GUI/task to an arbitrary logged-on user.
        var session = Process.GetCurrentProcess().SessionId; if (session == 0) return null;
        var w = GetShellWindow(); if (w == IntPtr.Zero || GetWindowThreadProcessId(w, out var pid) == 0 || pid == 0) return null;
        try { using var shell = Process.GetProcessById((int)pid); if (shell.SessionId != session) return null; } catch { return null; }
        var p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return null;
        try
        {
            if (!OpenProcessToken(p, 8, out var t)) return null;
            try { using var id = new WindowsIdentity(t); using var me = WindowsIdentity.GetCurrent(); return id.User is { } user && user == me.User && StartupPolicy.SidAllowed(user.Value) ? user.Value : null; }
            finally { CloseHandle(t); }
        }
        finally { CloseHandle(p); }
    }
    internal TaskSchedulerNative()
    {
        var init = CoInitializeEx(IntPtr.Zero, 0); // current STA is also fine (RPC_E_CHANGED_MODE)
        initialized = init >= 0; if (init < 0 && init != unchecked((int)0x80010106)) Hr(init);
        try
        {
            var cls = new Guid("0f87369f-a4e5-4cfc-bd3e-73e6154572dd"); var iid = new Guid("2faba4c7-4da9-4013-9697-20cc3fd40f85");
            Hr(CoCreateInstance(ref cls, IntPtr.Zero, 1, ref iid, out service));
            Hr(((delegate* unmanaged[Stdcall]<IntPtr, Variant, Variant, Variant, Variant, int>)Slot(service, 10))(service, default, default, default, default));
            var path = Marshal.StringToBSTR(@"\");
            try { IntPtr f; Hr(((delegate* unmanaged[Stdcall]<IntPtr, IntPtr, IntPtr*, int>)Slot(service, 7))(service, path, &f)); folder = f; }
            finally { Marshal.FreeBSTR(path); }
        }
        catch { Dispose(); throw; }
    }
    internal TaskSnapshot? Read(string name)
    {
        var p = Marshal.StringToBSTR(name); IntPtr t = IntPtr.Zero;
        try
        {
            var hr = ((delegate* unmanaged[Stdcall]<IntPtr, IntPtr, IntPtr*, int>)Slot(folder, 13))(folder, p, &t);
            if (hr == unchecked((int)0x80070002) || hr == unchecked((int)0x80070003)) return null; // only not-found is absence
            Hr(hr);
            IntPtr xml = IntPtr.Zero, sd = IntPtr.Zero;
            try
            {
                Hr(((delegate* unmanaged[Stdcall]<IntPtr, IntPtr*, int>)Slot(t, 20))(t, &xml));
                Hr(((delegate* unmanaged[Stdcall]<IntPtr, int, IntPtr*, int>)Slot(t, 21))(t, 7 /* owner/group/DACL */, &sd));
                return new(Marshal.PtrToStringBSTR(xml), Marshal.PtrToStringBSTR(sd));
            }
            finally { Marshal.FreeBSTR(xml); Marshal.FreeBSTR(sd); }
        }
        finally { Marshal.FreeBSTR(p); Release(t); }
    }
    internal void Put(string name, TaskSnapshot task, string sid, bool create)
    {
        var p = Marshal.StringToBSTR(name); var xml = Marshal.StringToBSTR(task.Xml);
        var user = Variant.String(sid); var sd = Variant.String(task.Sddl); IntPtr t = IntPtr.Zero;
        try
        {
            // TASK_DONT_ADD_PRINCIPAL_ACE avoids an implicit writable task ACE for the interactive user.
            Hr(((delegate* unmanaged[Stdcall]<IntPtr, IntPtr, IntPtr, int, Variant, Variant, int, Variant, IntPtr*, int>)Slot(folder, 16))
                (folder, p, xml, (create ? 2 : 4) | 0x10, user, default, 3 /* TASK_LOGON_INTERACTIVE_TOKEN */, sd, &t));
        }
        finally { Release(t); Marshal.FreeBSTR(p); Marshal.FreeBSTR(xml); user.Free(); sd.Free(); }
    }
    internal void Delete(string name)
    {
        var p = Marshal.StringToBSTR(name);
        try { Hr(((delegate* unmanaged[Stdcall]<IntPtr, IntPtr, int, int>)Slot(folder, 15))(folder, p, 0)); }
        finally { Marshal.FreeBSTR(p); }
    }
    public void Dispose() { Release(folder); folder = IntPtr.Zero; Release(service); service = IntPtr.Zero; if (initialized) CoUninitialize(); }
}
