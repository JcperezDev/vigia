using Vigia;

// Motor real con registro fixture en memoria y VIGIA_DATA aislado; ninguna preferencia de Windows.
if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("VIGIA_DATA")))
    throw new InvalidOperationException("Usa VIGIA_DATA aislado para estas pruebas.");
var report = Tweaks.SelfTest() + Environment.NewLine + Suggestions.SelfTest();
Console.WriteLine(report);
var lines = report.Split('\n');
var ok = lines.Count(l => l.StartsWith("OK"));
var fail = lines.Count(l => l.StartsWith("FAIL"));
Console.WriteLine($"fixtures: {ok} OK / {fail} FAIL");
return fail == 0 ? 0 : 1;
