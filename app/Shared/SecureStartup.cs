using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Xml;
using System.Xml.Linq;

namespace VigiaStartup;

internal sealed record TaskSnapshot(string Xml, string Sddl);
internal interface IStartupStore
{
    TaskSnapshot? Read(); string? ReadRun(); string? ReadLegacy();
    bool RunEnabled() => true;
    string? AccountName => null;
    void Put(TaskSnapshot task); void Delete(); void DeleteRun(); void DeleteLegacy();
    /// <summary>Rollback only: removes the task this transaction just created (create-only), even if its read-back is malformed.</summary>
    void DeleteCreated();
}

/// <summary>Closed policy shared by the UI and trimmed installer. No environment escape hatches.</summary>
internal static class StartupPolicy
{
    internal const string Sddl = "O:BAG:SYD:P(A;;GA;;;SY)(A;;GA;;;BA)";
    internal const string Marker = "urn:vigia:startup:v2";
    internal static readonly XNamespace Ns = "http://schemas.microsoft.com/windows/2004/02/mit/task";
    /// <summary>Task path. Task Scheduler rewrites RegistrationInfo/URI to this path on read-back, so the marker lives in Description.</summary>
    internal static string TaskName(string sid) => @"\Vigia Inicio " + sid;
    /// <summary>DOMAIN\user for a SID. Task Scheduler stores the logon trigger UserId in this form even when registered with a SID.</summary>
    internal static string? AccountOf(string sid)
    {
        try { return new SecurityIdentifier(sid).Translate(typeof(NTAccount)).Value; } catch { return null; }
    }
    internal static bool Trusted(SecurityIdentifier sid) => sid.Value is "S-1-5-18" or "S-1-5-32-544" or "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";
    internal static bool SidAllowed(string sid) => System.Text.RegularExpressions.Regex.IsMatch(sid, @"^S-1-5-21-\d+-\d+-\d+-\d+$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);
    internal static bool PathAllowed(string exe, string programFiles)
    {
        try
        {
            if (!Path.IsPathFullyQualified(exe) || exe.StartsWith(@"\\") || exe.Contains('%') || exe.Contains('/')
                || !string.Equals(Path.GetFullPath(exe), exe, StringComparison.OrdinalIgnoreCase)) return false;
            var versions = Path.Combine(programFiles, "Vigia", "versiones");
            var dir = Path.GetDirectoryName(exe)!;
            var ver = Path.GetFileName(dir);
            return Path.GetFileName(exe).Equals("Vigia.exe", StringComparison.OrdinalIgnoreCase)
                && string.Equals(Path.GetDirectoryName(dir), versions, StringComparison.OrdinalIgnoreCase)
                && Version.TryParse(ver, out var v) && v.ToString(3) == ver && v.Revision < 0;
        }
        catch { return false; }
    }
    internal static string Xml(string exe, string sid, bool enabled) =>
        new XDocument(new XElement(Ns + "Task", new XAttribute("version", "1.2"),
            new XElement(Ns + "RegistrationInfo", new XElement(Ns + "URI", TaskName(sid)), new XElement(Ns + "Description", Marker)),
            new XElement(Ns + "Triggers", new XElement(Ns + "LogonTrigger", new XElement(Ns + "Enabled", true), new XElement(Ns + "UserId", sid))),
            new XElement(Ns + "Principals", new XElement(Ns + "Principal", new XAttribute("id", "User"), new XElement(Ns + "UserId", sid), new XElement(Ns + "LogonType", "InteractiveToken"), new XElement(Ns + "RunLevel", "HighestAvailable"))),
            new XElement(Ns + "Settings", new XElement(Ns + "MultipleInstancesPolicy", "IgnoreNew"), new XElement(Ns + "DisallowStartIfOnBatteries", false),
                new XElement(Ns + "StopIfGoingOnBatteries", false), new XElement(Ns + "AllowHardTerminate", false), new XElement(Ns + "StartWhenAvailable", true),
                new XElement(Ns + "Enabled", enabled), new XElement(Ns + "Hidden", true), new XElement(Ns + "ExecutionTimeLimit", "PT0S")),
            new XElement(Ns + "Actions", new XAttribute("Context", "User"), new XElement(Ns + "Exec", new XElement(Ns + "Command", exe), new XElement(Ns + "Arguments", "--tray"), new XElement(Ns + "WorkingDirectory", Path.GetDirectoryName(exe)))))).ToString(SaveOptions.DisableFormatting);

    internal static XElement Parse(string xml)
    {
        if (xml.Length > 65536) throw new InvalidDataException();
        using var sr = new StringReader(xml);
        using var xr = XmlReader.Create(sr, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, MaxCharactersInDocument = 65536 });
        return XElement.Load(xr);
    }
    static string Value(XElement root, params string[] path) { XElement? n = root; foreach (var p in path) n = n?.Element(Ns + p); return n?.Value ?? ""; }
    // Task Scheduler omits default-true Enabled elements on read-back (Settings and trigger): absent means enabled.
    internal static bool Enabled(string xml) => Value(Parse(xml), "Settings", "Enabled") is "" or "true" && Value(Parse(xml), "Triggers", "LogonTrigger", "Enabled") != "false";
    internal static string Command(string xml) => Value(Parse(xml), "Actions", "Exec", "Command");
    internal static bool Owned(TaskSnapshot t, string sid, string pf, string? accountName = null)
    {
        try
        {
            if (!SafeDescriptor(t.Sddl) || !SidAllowed(sid)) return false;
            var x = Parse(t.Xml); var command = Command(t.Xml);
            // Only the verified current identity is accepted as an alias of the SID in the trigger.
            accountName ??= AccountOf(sid);
            var trigger = x.Element(Ns + "Triggers")?.Element(Ns + "LogonTrigger")?.Element(Ns + "UserId");
            if (trigger is not null && accountName is not null && string.Equals(trigger.Value, accountName, StringComparison.OrdinalIgnoreCase)) trigger.Value = sid;
            if (!PathAllowed(command, pf) || Value(x, "RegistrationInfo", "URI") != TaskName(sid)
                || Value(x, "RegistrationInfo", "Description") != Marker
                || Value(x, "Triggers", "LogonTrigger", "Enabled") is not ("" or "true")
                || Value(x, "Settings", "Hidden") != "true"
                || Value(x, "Settings", "MultipleInstancesPolicy") != "IgnoreNew"
                || Value(x, "Settings", "ExecutionTimeLimit") != "PT0S"
                || x.Element(Ns + "Actions")?.Attribute("Context")?.Value != "User"
                || x.Element(Ns + "Principals")?.Element(Ns + "Principal")?.Attribute("id")?.Value != "User") return false;
            return Shape(x, sid, command, legacy: false);
        }
        catch { return false; }
    }
    static bool Only(XElement? e, params string[] names) => e is not null && e.Elements().All(c => names.Contains(c.Name.LocalName) && c.Name.Namespace == Ns)
        && names.All(n => e.Elements(Ns + n).Count() <= 1);
    static bool Shape(XElement x, string sid, string exe, bool legacy)
    {
        var triggers = x.Element(Ns + "Triggers"); var principals = x.Element(Ns + "Principals"); var actions = x.Element(Ns + "Actions");
        if (x.Name != Ns + "Task" || !Only(x, "RegistrationInfo", "Triggers", "Principals", "Settings", "Actions")
            || !Only(triggers, "LogonTrigger") || triggers!.Elements().Count() != 1
            || !(legacy ? Only(triggers.Element(Ns + "LogonTrigger"), "Enabled", "UserId", "Delay") : Only(triggers.Element(Ns + "LogonTrigger"), "Enabled", "UserId"))
            || Value(x, "Triggers", "LogonTrigger", "UserId") != sid
            || !Only(principals, "Principal") || principals!.Elements().Count() != 1
            || !Only(principals.Element(Ns + "Principal"), "UserId", "LogonType", "RunLevel")
            || Value(x, "Principals", "Principal", "UserId") != sid
            || Value(x, "Principals", "Principal", "LogonType") != "InteractiveToken"
            || Value(x, "Principals", "Principal", "RunLevel") != "HighestAvailable"
            || !Only(actions, "Exec") || actions!.Elements().Count() != 1
            || !Only(actions.Element(Ns + "Exec"), "Command", "Arguments", "WorkingDirectory")) return false;
        var arg = Value(x, "Actions", "Exec", "Arguments");
        if (legacy && Value(x, "Triggers", "LogonTrigger", "Delay") is not ("" or "PT20S")) return false;
        if (arg != "--tray" && !(legacy && arg == "")) return false;
        var wd = Value(x, "Actions", "Exec", "WorkingDirectory");
        return (wd.TrimEnd('\\') == Path.GetDirectoryName(exe) || legacy && wd == "")
            && Value(x, "Settings", "Enabled") is "" or "true" or "false";
    }
    internal static bool LegacyOwned(string? xml, string sid, string pf, string? legacyDir, string? accountName = null)
    {
        try
        {
            if (xml is null || !SidAllowed(sid)) return false;
            var exe = Command(xml);
            var known = PathAllowed(exe, pf) || legacyDir is not null && string.Equals(exe, Path.Combine(legacyDir, "Vigia.exe"), StringComparison.OrdinalIgnoreCase);
            var x = Parse(xml);
            // 0.20.17 used DOMAIN\user, not a SID. Only the verified current identity is an alias.
            foreach (var node in x.Descendants(Ns + "UserId"))
                if (accountName is not null && string.Equals(node.Value, accountName, StringComparison.OrdinalIgnoreCase)) node.Value = sid;
            return known && Shape(x, sid, exe, legacy: true);
        }
        catch { return false; }
    }
    internal static bool RunOwned(string? run, string pf, string? legacyDir)
    {
        if (run is null || !run.StartsWith('"')) return false;
        var end = run.IndexOf('"', 1); if (end <= 1) return false;
        var exe = run[1..end]; var args = run[(end + 1)..].Trim();
        return (args == "--tray" || args == "") && (PathAllowed(exe, pf) || legacyDir is not null && string.Equals(exe, Path.Combine(legacyDir, "Vigia.exe"), StringComparison.OrdinalIgnoreCase));
    }
    internal static bool SafeDescriptor(string sddl)
    {
        try
        {
            var sd = new RawSecurityDescriptor(sddl);
            if (sd.Owner is null || !Trusted(sd.Owner) || sd.DiscretionaryAcl is not { Count: > 0 } acl) return false;
            foreach (GenericAce a in acl)
            {
                if (a is not CommonAce c || c.IsCallback) return false;
                if (c.AceQualifier == AceQualifier.AccessAllowed && !Trusted(c.SecurityIdentifier) && (c.AccessMask & ~0x001200A9) != 0) return false;
            }
            return true;
        }
        catch { return false; }
    }
    internal const FileSystemRights WriteMask = FileSystemRights.WriteData | FileSystemRights.AppendData | FileSystemRights.WriteExtendedAttributes | FileSystemRights.WriteAttributes
        | FileSystemRights.Delete | FileSystemRights.DeleteSubdirectoriesAndFiles | FileSystemRights.ChangePermissions | FileSystemRights.TakeOwnership;
    /// <summary>Why the install directory is not trustworthy, or null when it is. The reason carries the path and the
    /// account to blame so the installer can tell the user what to fix instead of showing a bare label.
    /// Shape: "&lt;tag&gt; &lt;path&gt;" or "&lt;tag&gt; &lt;path&gt; | &lt;acl reason&gt;". Callers must only rely on the first token.</summary>
    internal static string? ProtectionProblem(string root)
    {
        try
        {
            var top = new DirectoryInfo(root); if (!top.Exists) return "missing-directory " + root;
            for (var d = top; d is not null; d = d.Parent)
            {
                if ((d.Attributes & FileAttributes.ReparsePoint) != 0) return (d == top ? "reparse-root " : "reparse-directory ") + d.FullName;
                // Ancestors cannot allow replacement of the trusted directory. At a volume root, creating unrelated
                // folders is normal; DeleteChild is not. All descendants get the complete write-rights check.
                if (AclReason(d.GetAccessControl(), d == top ? WriteMask : AncestorMask) is { } why)
                    return (d == top ? "unsafe-root-acl " : "unsafe-ancestor-acl ") + d.FullName + " | " + why;
            }
            int count = 0;
            foreach (var f in top.EnumerateFileSystemInfos("*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = 0, IgnoreInaccessible = false }))
            {
                if (++count > 8000) return "file-limit " + top.FullName;
                if ((f.Attributes & FileAttributes.ReparsePoint) != 0) return "reparse-file " + f.FullName;
                if (AclReason(f is DirectoryInfo di ? di.GetAccessControl() : ((FileInfo)f).GetAccessControl(), WriteMask) is { } w)
                    return "unsafe-file-acl " + f.FullName + " | " + w;
            }
            return null;
        }
        catch (Exception e) { return "cannot-verify-acl " + root + " | " + e.GetType().Name + ": " + e.Message; }
    }
    /// <summary>Which account makes this ACL untrustworthy ("owner X" / "allow X" / "no-acl"), or null when it is fine.</summary>
    internal static string? AclReason(FileSystemSecurity sec, FileSystemRights mask = WriteMask)
    {
        var owner = sec.GetOwner(typeof(SecurityIdentifier)) as SecurityIdentifier;
        if (owner is null || !Trusted(owner)) return "owner " + Who(owner);
        var raw = new RawSecurityDescriptor(sec.GetSecurityDescriptorBinaryForm(), 0);
        if (raw.DiscretionaryAcl is null) return "no-acl";
        foreach (FileSystemAccessRule r in sec.GetAccessRules(true, true, typeof(SecurityIdentifier)))
            if (r.AccessControlType == AccessControlType.Allow && (r.PropagationFlags & PropagationFlags.InheritOnly) == 0
                && !Trusted((SecurityIdentifier)r.IdentityReference) && (r.FileSystemRights & mask) != 0)
                return "allow " + Who((SecurityIdentifier)r.IdentityReference);
        return null;
    }
    internal static bool AclProblem(FileSystemSecurity sec, FileSystemRights mask = WriteMask) => AclReason(sec, mask) is not null;
    /// <summary>What an ancestor must not allow: replacing the trusted directory or changing its permissions.</summary>
    internal const FileSystemRights AncestorMask = FileSystemRights.DeleteSubdirectoriesAndFiles | FileSystemRights.Delete | FileSystemRights.ChangePermissions | FileSystemRights.TakeOwnership;
    /// <summary>Readable account for a SID; the SID itself when it cannot be resolved (a user from another Windows).</summary>
    static string Who(SecurityIdentifier? sid)
    {
        if (sid is null) return "sin dueño";
        try { return ((NTAccount)sid.Translate(typeof(NTAccount))).Value; } catch { return sid.Value; }
    }
}

/// <summary>Pure transaction coordinator. Backup is in memory: never re-register an unsafe legacy action.</summary>
internal static class StartupTransition
{
    internal static void Migrate(IStartupStore store, string exe, string sid, string pf, string? legacyDir = null, bool preserveAbsent = false)
    {
        var old = store.Read();
        if (old is not null && !StartupPolicy.Owned(old, sid, pf)) throw new InvalidOperationException("unowned-startup-task");
        var run = store.ReadRun(); var legacy = store.ReadLegacy();
        bool legacyOwned = StartupPolicy.LegacyOwned(legacy, sid, pf, legacyDir, store.AccountName), runOwned = StartupPolicy.RunOwned(run, pf, legacyDir);
        if (old is null && !runOwned && !legacyOwned)
        {
            if (preserveAbsent) Replace(store, new(StartupPolicy.Xml(exe, sid, false), StartupPolicy.Sddl), null, sid, pf);
            return; // fresh install leaves the one-time factory default to the UI; upgrade keeps opt-out
        }
        bool enabled = old is not null ? StartupPolicy.Enabled(old.Xml) : runOwned ? store.RunEnabled() : legacyOwned && StartupPolicy.Enabled(legacy!);
        Replace(store, new(StartupPolicy.Xml(exe, sid, enabled), StartupPolicy.Sddl), old, sid, pf);
        // Delete sources only after read-back. A crash can leave duplicates, but --tray is single-instance.
        if (legacyOwned) store.DeleteLegacy();
        if (runOwned) store.DeleteRun();
    }
    internal static void Set(IStartupStore store, bool on, string exe, string sid, string pf, string? legacyDir = null)
    {
        var old = store.Read();
        if (old is not null && !StartupPolicy.Owned(old, sid, pf)) throw new InvalidOperationException("unowned-startup-task");
        Replace(store, new(StartupPolicy.Xml(exe, sid, on), StartupPolicy.Sddl), old, sid, pf);
        if (StartupPolicy.LegacyOwned(store.ReadLegacy(), sid, pf, legacyDir, store.AccountName)) store.DeleteLegacy();
        if (StartupPolicy.RunOwned(store.ReadRun(), pf, legacyDir)) store.DeleteRun();
    }
    internal static void Remove(IStartupStore store, string exe, string sid, string pf, string? legacyDir = null)
    {
        var old = store.Read();
        if (old is not null && !StartupPolicy.Owned(old, sid, pf)) throw new InvalidOperationException("unowned-startup-task");
        if (old is not null) store.Delete();
        if (store.Read() is not null) throw new InvalidOperationException("startup-delete-not-verified");
        if (StartupPolicy.LegacyOwned(store.ReadLegacy(), sid, pf, legacyDir, store.AccountName)) store.DeleteLegacy();
        if (StartupPolicy.RunOwned(store.ReadRun(), pf, legacyDir)) store.DeleteRun();
    }
    static void Replace(IStartupStore store, TaskSnapshot next, TaskSnapshot? backup, string sid, string pf)
    {
        var written = false;
        try
        {
            store.Put(next);
            written = true;
            var read = store.Read();
            if (read is null || !StartupPolicy.Owned(read, sid, pf) || StartupPolicy.Command(read.Xml) != StartupPolicy.Command(next.Xml)
                || StartupPolicy.Enabled(read.Xml) != StartupPolicy.Enabled(next.Xml)) throw new InvalidOperationException("startup-write-not-verified");
        }
        catch
        {
            // Only a previously validated protected task may be restored. Never revive a user-writable legacy task.
            // With no backup, the only task to remove is the one Put just created (create-only): its read-back may be
            // what failed, so the ownership check of Delete would refuse it and hide the real error. Nothing written: nothing to undo.
            try { if (backup is not null) store.Put(backup); else if (written) store.DeleteCreated(); }
            catch { /* the original failure is what matters to the caller */ }
            throw;
        }
    }
}
