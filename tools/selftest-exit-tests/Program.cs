using System.Diagnostics;
using Vigia;

Func<string, Func<int>, TextWriter, int> run = SelfTestExit.RunSelfTest;
// Solo este arnés admite fixtures. No hay interruptor ni variable de fallo en Vigia.
if (args is ["--fixture", var mode, var target])
{
    try
    {
        return run(target, () => mode switch
        {
            "unexpected" => throw new InvalidOperationException("fixture-sensitive-child"),
            _ => throw new ArgumentException("fixture-unknown-mode")
        }, Console.Error);
    }
    catch (Exception) { Console.Error.WriteLine("FAIL fixture: exception escaped boundary"); return 99; }
}
var root = Path.Combine(Path.GetTempPath(), "vigia-exit-fixture-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(root);
var ok = 0;
var fail = 0;
void Check(bool condition, string name)
{
    Console.WriteLine((condition ? "OK " : "FAIL ") + name);
    if (condition) ok++; else fail++;
}
try
{
    var output = Path.Combine(root, "report.txt");
    using var error = new StringWriter();
    int? rc = null;
    Exception? escaped = null;
    try { rc = run(output, () => throw new InvalidOperationException("fixture-sensitive-message"), error); }
    catch (Exception e) { escaped = e; }
    Check(escaped is null && rc == 2, "unexpected InvalidOperationException exits 2 without escaping");
    var report = File.Exists(output) ? File.ReadAllText(output) : "";
    Check(report.StartsWith("FAIL ") && report.Contains("InvalidOperationException"), "failure report identifies interrupted selftest");
    Check(error.ToString().Contains("FAIL") && !error.ToString().Contains("fixture-sensitive-message")
        && !report.Contains("fixture-sensitive-message") && !report.Contains(root), "diagnostics omit raw messages and paths");

    using var blockedError = new StringWriter();
    escaped = null;
    rc = null;
    try { rc = run(root, () => throw new InvalidOperationException("fixture-sensitive-message"), blockedError); }
    catch (Exception e) { escaped = e; }
    Check(escaped is null && rc == 2, "unwritable output does not escape the error handler");
    Check(blockedError.ToString().Contains("FAIL") && blockedError.ToString().Contains("no se pudo escribir")
        && !blockedError.ToString().Contains(root), "unwritable report has a safe stderr diagnostic");

    escaped = null;
    rc = null;
    try { rc = run(output, () => throw new InvalidOperationException("fixture-sensitive-message"), new BrokenWriter()); }
    catch (Exception e) { escaped = e; }
    Check(escaped is null && rc == 2 && File.ReadAllText(output).StartsWith("FAIL "), "broken stderr still returns 2 and writes failure report");

    escaped = null;
    rc = null;
    try { rc = run(root, () => throw new InvalidOperationException(), new BrokenWriter()); }
    catch (Exception e) { escaped = e; }
    Check(escaped is null && rc == 2, "both diagnostic destinations unavailable still returns failure");

    foreach (var childOutput in new[] { output, root })
    {
        var start = new ProcessStartInfo(Environment.ProcessPath!) { UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true };
        if (string.Equals(Path.GetFileNameWithoutExtension(Environment.ProcessPath), "dotnet", StringComparison.OrdinalIgnoreCase))
            start.ArgumentList.Add(System.Reflection.Assembly.GetExecutingAssembly().Location);
        foreach (var arg in new[] { "--fixture", "unexpected", childOutput }) start.ArgumentList.Add(arg);
        using var child = Process.Start(start)!;
        var childErrorTask = child.StandardError.ReadToEndAsync();
        var childStdoutTask = child.StandardOutput.ReadToEndAsync();
        if (!child.WaitForExit(10000)) { child.Kill(); throw new TimeoutException("fixture timeout"); }
        var childError = childErrorTask.GetAwaiter().GetResult();
        var childStdout = childStdoutTask.GetAwaiter().GetResult();
        Check(child.ExitCode == 2 && childError.Contains("FAIL --selftest:")
            && !childError.Contains("fixture-sensitive-child") && childStdout == "",
            "fixture process exits 2 with safe stderr (output " + (childOutput == root ? "blocked" : "writable") + ")");
    }

    foreach (var (text, expected) in new[] { ("OK fixture\n", 0), ("OK fixture\nFAIL fixture\n", 1) })
    {
        using var normalError = new StringWriter();
        var normalRc = run(output, () => { File.WriteAllText(output, text); return expected; }, normalError);
        Check(normalRc == expected && File.ReadAllText(output) == text && normalError.ToString() == "",
            $"completed report and exit {expected} are preserved exactly");
    }

    foreach (var ioError in new Exception[] { new IOException("fixture-sensitive-io"), new UnauthorizedAccessException("fixture-sensitive-access") })
    {
        using var ioDiagnostic = new StringWriter();
        var ioRc = run(output, () => throw ioError, ioDiagnostic);
        Check(ioRc == 2 && File.ReadAllText(output).StartsWith("FAIL ")
            && ioDiagnostic.ToString().Contains(ioError.GetType().Name)
            && !ioDiagnostic.ToString().Contains(ioError.Message), "report-writing error retains safe exception category " + ioError.GetType().Name);
    }

    foreach (var fatal in new Exception[] { new OutOfMemoryException(), new StackOverflowException(), new AccessViolationException(),
        new TypeInitializationException("fixture-type", new OutOfMemoryException()),
        new AggregateException(new InvalidOperationException(), new AccessViolationException()) })
    {
        File.WriteAllText(output, "sentinel");
        using var fatalError = new StringWriter();
        escaped = null;
        try { run(output, () => throw fatal, fatalError); }
        catch (Exception e) { escaped = e; } // Objetos sintéticos; no agotamiento ni fallo nativo reales.
        Check(ReferenceEquals(escaped, fatal) && File.ReadAllText(output) == "sentinel" && fatalError.ToString() == "",
            "fatal exception is not converted to ordinary failure: " + fatal.GetType().Name);
    }
}
finally { Directory.Delete(root, true); }
Console.WriteLine($"selftest-exit: {ok} OK / {fail} FAIL");
return fail == 0 ? 0 : 1;

sealed class BrokenWriter : StringWriter
{
    public override void WriteLine(string? value) => throw new IOException("fixture-sensitive-writer");
}
