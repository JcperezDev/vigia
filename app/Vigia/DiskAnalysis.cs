using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Vigia;

public sealed record DiskAnalysisResult(int? Percent, string? Error);

/// <summary>Interpreta únicamente la línea de fragmentación total, nunca el progreso del análisis.</summary>
public static class DiskAnalysis
{
    public static DiskAnalysisResult Parse(int code, string output, string error, bool timedOut = false)
    {
        if (timedOut) return new(null, "El análisis tardó demasiado. Puedes volver a intentarlo.");
        if (code != 0 || !string.IsNullOrWhiteSpace(error) || Regex.Matches(output, @"0x([0-9a-fA-F]{8})").Any(m => m.Groups[1].Value != "00000000"))
            return new(null, "Windows no permitió completar el análisis.");
        var plain = new string(output.Normalize(NormalizationForm.FormD).Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).ToArray());
        var matches = Regex.Matches(plain, @"(?im)^\s*(?:Total fragmented space|Espacio fragmentado total|Espace fragmente total|Fragmentierter Speicherplatz insgesamt|Espaco fragmentado total)\s*=\s*(\d{1,3})\s*%\s*$");
        // defrag /A /V imprime el informe previo y el posterior; en un análisis ambos deben coincidir. Si difieren, no se adivina.
        var values = matches.Select(m => int.TryParse(m.Groups[1].Value, out var v) ? v : -1).Distinct().ToList();
        if (matches.Count is >= 1 and <= 2 && values.Count == 1 && values[0] is >= 0 and <= 100)
            return new(values[0], null);
        return new(null, "Windows no devolvió un porcentaje de fragmentación válido.");
    }
}
