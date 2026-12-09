using VigiaStartup;
using System.Security.AccessControl;
using System.Security.Principal;
static class StartupTests
{
public static int Run()
{
int failures = 0, count = 0;
void Check(bool ok, string name) { count++; if (!ok) failures++; Console.WriteLine($"{(ok ? "OK" : "FAIL")} {name}"); }
var pf = @"C:\Program Files";
var exe = pf + @"\Vigia\versiones\0.21.12\Vigia.exe";
var sid = "S-1-5-21-1-2-3-1001";
var xml = StartupPolicy.Xml(exe, sid, true);
var task = new TaskSnapshot(xml, StartupPolicy.Sddl);
Check(StartupPolicy.PathAllowed(exe, pf), "fixed production version path");
foreach (var p in new[] { @"C:\Users\x\Vigia.exe", @"C:\Program FilesX\Vigia\versiones\0.21.12\Vigia.exe", pf + @"\VigiaDev\app\Vigia.exe", pf + @"\Vigia\out\Vigia.exe", pf + @"\Vigia\versiones\..\Vigia.exe", pf + @"\Vigia\versiones\0.21.12\evil.exe", @"\\server\Vigia.exe", "%ProgramFiles%\\Vigia.exe" })
    Check(!StartupPolicy.PathAllowed(p, pf), "reject path " + p);
Check(StartupPolicy.Owned(task, sid, pf), "owned highest interactive --tray task accepted");
foreach (var pair in new[] { ("--tray", "--broker x 1"), ("HighestAvailable", "LeastPrivilege"), ("InteractiveToken", "ServiceAccount"), (sid, "S-1-5-18"), ("<Actions Context=\"User\">", "<Actions Context=\"User\"><Exec><Command>evil.exe</Command></Exec>") })
    Check(!StartupPolicy.Owned(task with { Xml = xml.Replace(pair.Item1, pair.Item2) }, sid, pf), "reject altered task " + pair.Item1);
Check(!StartupPolicy.Owned(task with { Xml = xml.Replace("<Hidden>true</Hidden>", "<Hidden>false</Hidden>") }, sid, pf), "task cannot claim hidden startup without Hidden");
Check(!StartupPolicy.Owned(task with { Xml = xml.Replace("<Enabled>true</Enabled><UserId>", "<Enabled>false</Enabled><UserId>") }, sid, pf), "disabled logon trigger is not a valid enabled startup");
Check(!StartupPolicy.Owned(task with { Xml = "<Task>" }, sid, pf), "reject malformed XML");
Check(!StartupPolicy.Owned(task with { Sddl = $"O:BAG:SYD:(A;;GA;;;{sid})" }, sid, pf), "reject user writable task");
Check(!StartupPolicy.Owned(task with { Sddl = $"O:{sid}G:SYD:(A;;GA;;;BA)(A;;GA;;;SY)" }, sid, pf), "reject task owned by user");
Check(!StartupPolicy.Owned(task with { Xml = xml.Replace("<LogonTrigger>", "<LogonTrigger><Delay>PT3M</Delay>") }, sid, pf), "reject unexpected trigger nodes");
// Real Task Scheduler read-back (observed on Windows 11 26300 with a disabled probe task): URI becomes the task path,
// a default-true trigger Enabled is omitted, the trigger UserId becomes DOMAIN\user, Settings gain IdleSettings, order changes.
var account = @"MACHINE\Owner";
string ReadBack(string x, string user) => x
    .Replace("<Enabled>true</Enabled><UserId>" + sid + "</UserId></LogonTrigger>", "<UserId>" + user + "</UserId></LogonTrigger>")
    .Replace("<ExecutionTimeLimit>PT0S</ExecutionTimeLimit>", "<ExecutionTimeLimit>PT0S</ExecutionTimeLimit><IdleSettings><StopOnIdleEnd>true</StopOnIdleEnd><RestartOnIdle>false</RestartOnIdle></IdleSettings>");
Check(xml.Contains("<URI>" + StartupPolicy.TaskName(sid) + "</URI>") && xml.Contains("<Description>" + StartupPolicy.Marker + "</Description>"), "registered XML carries the real task path as URI and the marker in Description");
var back = new TaskSnapshot(ReadBack(xml, account), StartupPolicy.Sddl);
Check(StartupPolicy.Owned(back, sid, pf, account), "scheduler read-back (URI=path, implicit trigger Enabled, DOMAIN\\user trigger) accepted");
Check(StartupPolicy.Enabled(back.Xml), "read-back with implicit trigger Enabled stays enabled");
Check(!StartupPolicy.Owned(back with { Xml = ReadBack(xml, @"MACHINE\Other") }, sid, pf, account), "read-back trigger for another account refused");
Check(!StartupPolicy.Owned(back with { Xml = back.Xml.Replace("<URI>" + StartupPolicy.TaskName(sid) + "</URI>", @"<URI>\Vigia Inicio S-1-5-21-9-9-9-9</URI>") }, sid, pf, account), "task registered under another user's path refused");
Check(!StartupPolicy.Owned(back with { Xml = back.Xml.Replace("<Description>" + StartupPolicy.Marker + "</Description>", "") }, sid, pf, account), "task without Vigia marker refused");
// Windows also drops a default-true Settings/Enabled on read-back (the disabled probe kept it only because false is not the default).
// Before this, an enabled task Vigia had just written was "not ours" and the install logged unowned-startup-task.
var backOn = back with { Xml = back.Xml.Replace("<Enabled>true</Enabled><Hidden>", "<Hidden>") };
Check(!backOn.Xml.Contains("<Enabled>"), "fixture: enabled read-back carries no Enabled element at all");
Check(StartupPolicy.Owned(backOn, sid, pf, account), "read-back with implicit Settings Enabled accepted");
Check(StartupPolicy.Enabled(backOn.Xml), "read-back with implicit Settings Enabled stays enabled");
Check(!StartupPolicy.Enabled(back.Xml.Replace("<Enabled>true</Enabled><Hidden>", "<Enabled>false</Enabled><Hidden>")), "explicit Settings Enabled false stays disabled");
// Rollback after a fresh create whose read-back fails must remove the task it just created, and report the real failure.
var fresh = new MemoryStore { Run = $"\"{exe}\" --tray", FailVerify = true, StrictDelete = true };
try { StartupTransition.Migrate(fresh, exe, sid, pf); Check(false, "fresh verify failure blocked"); }
catch (InvalidOperationException e) { Check(fresh.Task is null && fresh.Run is not null, "fresh create rolled back, Run kept"); Check(e.Message == "startup-write-not-verified", "real failure reported, not masked (" + e.Message + ")"); }
foreach (var enabled in new[] { true, false })
{
    var store = new MemoryStore { Run = enabled ? $"\"{exe}\" --tray" : null };
    StartupTransition.Migrate(store, exe, sid, pf);
    Check(enabled == (store.Task is not null) && store.Run is null, "Run migration preserves " + enabled);
}
var approvedOff = new MemoryStore { Run = $"\"{exe}\" --tray", ApprovedOn = false };
var olderOptOut = new MemoryStore();
StartupTransition.Migrate(olderOptOut, exe, sid, pf, preserveAbsent: true);
Check(olderOptOut.Task is not null && !StartupPolicy.Enabled(olderOptOut.Task.Xml), "pre-default-flag upgrade with absent startup preserves explicit historical opt-out");
StartupTransition.Migrate(approvedOff, exe, sid, pf);
Check(approvedOff.Task is not null && !StartupPolicy.Enabled(approvedOff.Task.Xml), "Task Manager StartupApproved opt-out preserved");
var oldExe = pf + @"\Vigia\versiones\0.21.11\Vigia.exe";
var oldTask = new TaskSnapshot(StartupPolicy.Xml(oldExe, sid, true), StartupPolicy.Sddl);
var updated = new MemoryStore { Task = oldTask };
StartupTransition.Migrate(updated, exe, sid, pf);
Check(updated.Task?.Xml == xml, "update repoints enabled task to new verified version");
var disabled = new MemoryStore { Task = new(StartupPolicy.Xml(oldExe, sid, false), StartupPolicy.Sddl) };
StartupTransition.Migrate(disabled, exe, sid, pf);
Check(disabled.Task is not null && !StartupPolicy.Enabled(disabled.Task.Xml), "disabled task remains disabled on update");
var foreign = new MemoryStore { Task = task with { Xml = xml.Replace("--tray", "--evil") }, Run = $"\"{exe}\" --tray" };
try { StartupTransition.Migrate(foreign, exe, sid, pf); Check(false, "foreign task blocked"); } catch (InvalidOperationException) { Check(foreign.Writes == 0 && foreign.Run is not null, "foreign task untouched, Run retained"); }
var failed = new MemoryStore { Task = oldTask, Run = $"\"{exe}\" --tray", FailVerify = true };
try { StartupTransition.Migrate(failed, exe, sid, pf); Check(false, "verify failure blocked"); } catch (InvalidOperationException) { Check(failed.Task == oldTask && failed.Run is not null, "failed verification rolls back task and preserves Run"); }
var unowned = new MemoryStore { Task = task with { Sddl = "O:BAG:SYD:(A;;GA;;;WD)" } };
try { StartupTransition.Set(unowned, false, exe, sid, pf); Check(false, "foreign removal blocked"); } catch (InvalidOperationException) { Check(unowned.Writes == 0, "uninstall never deletes an unowned task"); }
var own = new MemoryStore { Task = task };
StartupTransition.Set(own, false, exe, sid, pf);
Check(own.Task is not null && !StartupPolicy.Enabled(own.Task.Xml), "explicit opt-out is a persistent disabled task even if settings cannot be saved");
StartupTransition.Remove(own, exe, sid, pf);
Check(own.Task is null, "uninstall removes validated owned task");
var legacyXml = StartupPolicy.Xml(@"C:\Users\x\AppData\Local\Programs\Vigia\Vigia.exe", sid, true).Replace("<LogonTrigger>", "<LogonTrigger><Delay>PT20S</Delay>");
var legacy = new MemoryStore { Legacy = legacyXml };
StartupTransition.Migrate(legacy, exe, sid, pf, @"C:\Users\x\AppData\Local\Programs\Vigia");
Check(legacy.Task?.Xml == xml && legacy.Legacy is null, "known historical task migrates only after secure replacement");
var legacyBad = new MemoryStore { Legacy = "<Task><Actions><Exec><Command>Vigia.exe</Command></Exec></Actions></Task>" };
Check(StartupPolicy.LegacyOwned(legacyXml.Replace(sid, @"MACHINE\Owner"), sid, pf, @"C:\Users\x\AppData\Local\Programs\Vigia", @"MACHINE\Owner"), "historical DOMAIN user alias from verified identity accepted");
Check(!StartupPolicy.LegacyOwned(legacyXml.Replace(sid, @"MACHINE\Other"), sid, pf, @"C:\Users\x\AppData\Local\Programs\Vigia", @"MACHINE\Owner"), "foreign historical account refused");
StartupTransition.Migrate(legacyBad, exe, sid, pf);
Check(legacyBad.Legacy is not null && legacyBad.Writes == 0, "malformed historical task untouched");
var sec = new DirectorySecurity();
sec.SetOwner(new SecurityIdentifier("S-1-5-32-544"));
sec.SetAccessRuleProtection(true, false);
sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier("S-1-5-18"), FileSystemRights.FullControl, AccessControlType.Allow));
sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier("S-1-5-32-544"), FileSystemRights.FullControl, AccessControlType.Allow));
sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier("S-1-5-32-545"), FileSystemRights.ReadAndExecute, AccessControlType.Allow));
Check(!StartupPolicy.AclProblem(sec), "detached protected Admin/System owner+RX descriptor accepted");
sec.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier("S-1-5-21-9-8-7-1234"), FileSystemRights.WriteData, AccessControlType.Allow));
Check(StartupPolicy.AclProblem(sec), "any other SID write ACE rejected, not only current groups");
var tmp = Path.Combine(Path.GetTempPath(), "vigia-startup-unit-" + Guid.NewGuid().ToString("N"));
try
{
    Directory.CreateDirectory(tmp); File.WriteAllText(Path.Combine(tmp, "Vigia.exe"), "fixture");
    Check(StartupPolicy.ProtectionProblem(tmp) is not null, "real user writable fixture ACL rejected (no host ACL changes)");
    var keep = Environment.GetEnvironmentVariable("ProgramFiles");
    try
    {
        var fixedFolder = TaskSchedulerNative.KnownFolder(new("905e63b6-c1bf-494e-b29c-65b732d3d21a"));
        Environment.SetEnvironmentVariable("ProgramFiles", tmp);
        Check(TaskSchedulerNative.KnownFolder(new("905e63b6-c1bf-494e-b29c-65b732d3d21a")) == fixedFolder, "ProgramFiles environment cannot redirect the trusted root");
        try { SecureStartup.Set(Path.Combine(tmp, "Vigia.exe"), true); Check(false, "unsafe registration refused"); }
        catch (InvalidOperationException) { Check(true, "production API refuses before scheduler registration outside protected interactive install"); }
    }
    finally { Environment.SetEnvironmentVariable("ProgramFiles", keep); }
}
finally { Directory.Delete(tmp, true); }
Console.WriteLine($"{count} checks, {failures} failures; fixtures only, no Task Scheduler writes");
return failures == 0 ? 0 : 1;
}
sealed class MemoryStore : IStartupStore
{
    public TaskSnapshot? Task; public string? Run, Legacy; public int Writes; public bool FailVerify, StrictDelete;
    bool justWritten;
    public TaskSnapshot? Read() => FailVerify && justWritten ? Task! with { Xml = "bad" } : Task;
    public bool ApprovedOn = true;
    public bool RunEnabled() => ApprovedOn;
    public string? ReadRun() => Run;
    public string? ReadLegacy() => Legacy;
    public void Put(TaskSnapshot task) { Writes++; Task = task; justWritten = !justWritten; }
    // StrictDelete mirrors StartupStore.Delete: it refuses a task that does not pass the ownership read-back.
    public void Delete() { if (StrictDelete && Read() is { Xml: "bad" }) throw new InvalidOperationException("unowned-startup-task"); Writes++; Task = null; }
    public void DeleteCreated() { Writes++; Task = null; justWritten = false; }
    public void DeleteRun() { Writes++; Run = null; }
    public void DeleteLegacy() { Writes++; Legacy = null; }
}
}
