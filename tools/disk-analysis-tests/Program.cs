using Vigia;
var fails = 0; var count = 0;
void Check(bool ok, string label) { count++; Console.WriteLine($"{(ok ? "OK" : "FAIL")} {label}"); if (!ok) fails++; }
// Fixtures sintéticos de las etiquetas del informe, no capturas de este equipo.
foreach (var label in new[] { "Total fragmented space", "Espacio fragmentado total", "Espace fragmenté total", "Fragmentierter Speicherplatz insgesamt", "Espaço fragmentado total" })
    Check(DiskAnalysis.Parse(0, $"Analysis: 100%\r\n{label} = 12%\r\n", "").Percent == 12, label);
Check(DiskAnalysis.Parse(0, "Total fragmented space = 0%", "").Percent == 0, "cero real");
Check(DiskAnalysis.Parse(0, "Espacio fragmentado total = 12,5 %", "").Percent is null, "decimal no se trunca");
foreach (var text in new[] { "Analysis 100%", "Total fragmented space = 101%", "Total fragmented space = -2%", "", "Total fragmented space = 2%\nTotal fragmented space = 8%" })
    Check(DiskAnalysis.Parse(0, text, "").Percent is null, "sin resultado inequívoco: " + text);
Check(DiskAnalysis.Parse(5, "Total fragmented space = 12%", "Access denied").Percent is null, "exit error invalida cifra");
Check(DiskAnalysis.Parse(0, "Total fragmented space = 12% (0x89000000)", "").Percent is null, "HRESULT invalida cifra aun exit 0");
Check(DiskAnalysis.Parse(0, "Total fragmented space = 12%\nError (0x00000005)", "").Percent is null, "acceso denegado en stdout invalida resultado con exit 0");
Check(DiskAnalysis.Parse(0, "Total fragmented space = 12%", "Access denied").Percent is null, "stderr invalida cifra");
Check(DiskAnalysis.Parse(0, "Total fragmented space = 12%", "", true).Percent is null, "timeout invalida cifra");
Check(DiskAnalysis.Parse(5, "", "Access denied").Error is not null, "error tiene explicación");
Console.WriteLine($"{count - fails} OK, {fails} FAIL");
return fails == 0 ? 0 : 1;
