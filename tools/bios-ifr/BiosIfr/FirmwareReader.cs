using System.Security.Cryptography;

namespace BiosIfr;

/// <summary>Explora contenedores GUID LZMA y paquetes HII embebidos sin cargar ni ejecutar módulos.</summary>
public static class FirmwareReader
{
    private static readonly byte[] CompressionGuid = new Guid("EE4E5898-3914-4259-9D6E-DC7BD79403CF").ToByteArray();
    private static readonly byte[] English = "en-US\0"u8.ToArray();
    public const int MaximumImageSize = 128 * 1024 * 1024;

    public static Catalog Read(byte[] image)
    {
        if (image.Length > MaximumImageSize) throw new InvalidDataException("Imagen mayor que el límite de 128 MiB.");
        var catalog = new Catalog { ImageSha256 = Convert.ToHexStringLower(SHA256.HashData(image)) };
        Scan(image, "imagen", 0, catalog);
        return catalog;
    }

    private static void Scan(byte[] blob, string source, int depth, Catalog catalog)
    {
        var tables = new List<(int Offset, int Length, StringTable Table)>();
        int search = 0;
        while (search < blob.Length)
        {
            int found = blob.AsSpan(search).IndexOf(English);
            if (found < 0) break;
            int language = search + found, start = language - 46;
            search = language + English.Length;
            if (start < 0 || blob[start + 3] != 4) continue;
            int length = (int)BinaryData.U24(blob, start);
            if (length < 52 || start > blob.Length - length) continue;
            try
            {
                var table = HiiStrings.Parse(blob.AsSpan(start, length));
                if (table.Language != "en-US") continue;
                tables.Add((start, length, table));
                catalog.StringPackages++;
            }
            catch (InvalidDataException e) { catalog.Warnings.Add($"{source}: texto HII en 0x{start:X}: {e.Message}"); }
        }

        for (int p = 0; p <= blob.Length - 27; p++)
        {
            if (blob[p + 3] != 2 || blob[p + 4] != 0x0e || (blob[p + 5] & 0x80) == 0) continue;
            int headerLength = blob[p + 5] & 0x7f;
            if (headerLength is not (23 or 39 or 55 or 71)) continue;
            if (headerLength != 23 + 16 * (blob[p + 26] & 3)) continue;
            int length = (int)BinaryData.U24(blob, p);
            if (length < headerLength + 6 || p > blob.Length - length) continue;
            // Preferir el paquete cercano que cubra los tokens; conservar la distancia como desempate.
            var ordered = tables.OrderBy(t => t.Offset >= p + length ? t.Offset - (p + length) :
                p >= t.Offset + t.Length ? p - (t.Offset + t.Length) : 0).ToArray();
            try
            {
                var nearest = ordered.FirstOrDefault();
                var sets = IfrParser.ParsePackage(blob.AsSpan(p, length), nearest.Table?.Strings ?? new Dictionary<int, string>(),
                    source, p, nearest.Table is null ? null : nearest.Offset);
                int Missing(List<FormSet> candidate) => candidate.Sum(f =>
                    new[] { f.Name }.Concat(f.Forms.Select(x => x.Name))
                    .Concat(f.Questions.SelectMany(q => new[] { q.Name, q.Help }.Concat(q.Options.Select(o => o.Text))))
                    .Count(t => t.StartsWith("[texto HII #", StringComparison.Ordinal)));
                // Un paquete de errores pequeño puede estar pegado al IFR. Comprobar el vecino del otro lado.
                if (Missing(sets) != 0 && ordered.Length > 1)
                {
                    var alternative = ordered.Skip(1).FirstOrDefault(t => (t.Offset < p) != (nearest.Offset < p));
                    if (alternative.Table is not null)
                    {
                        var other = IfrParser.ParsePackage(blob.AsSpan(p, length), alternative.Table.Strings, source, p, alternative.Offset);
                        if (Missing(other) < Missing(sets)) { nearest = alternative; sets = other; }
                    }
                }
                if (nearest.Table is null) catalog.Warnings.Add($"{source}: sin textos en-US para paquete en 0x{p:X}.");
                catalog.FormSets.AddRange(sets);
                if (Missing(sets) != 0)
                    catalog.Warnings.Add($"{source}: faltan textos en el paquete asociado a 0x{p:X}.");
                p += length - 1;
            }
            catch (InvalidDataException e) { catalog.Warnings.Add($"{source}: paquete IFR rechazado en 0x{p:X}: {e.Message}"); }
        }

        search = 0;
        while (search < blob.Length)
        {
            int found = blob.AsSpan(search).IndexOf(CompressionGuid);
            if (found < 0) break;
            int guid = search + found;
            search = guid + CompressionGuid.Length;
            int start = guid - 4;
            if (start < 0 || start + 24 > blob.Length || blob[start + 3] != 2) continue;
            int length = (int)BinaryData.U24(blob, start), header = 4;
            // Las secciones extendidas anteponen UINT32 ExtendedSize al GUID.
            if (length == 0xffffff) continue;
            int dataOffset = BinaryData.U16(blob, start + header + 16);
            if (length <= dataOffset || dataOffset < 24 || start > blob.Length - length) continue;
            if (depth >= 8 || catalog.LzmaSections >= 1024) throw new InvalidDataException("Demasiados contenedores LZMA anidados.");
            long remaining = 256L * 1024 * 1024 - catalog.DecompressedBytes;
            if (remaining <= 0) throw new InvalidDataException("Límite total de descompresión excedido.");
            byte[] decoded;
            try { decoded = LzmaAlone.Decode(blob.AsSpan(start + dataOffset, length - dataOffset), (int)Math.Min(remaining, LzmaAlone.DefaultLimit)); }
            catch (InvalidDataException e) { throw new InvalidDataException($"{source}/0x{start:X}: {e.Message}", e); }
            catalog.LzmaSections++;
            catalog.DecompressedBytes += decoded.Length;
            catalog.MaximumCompressionDepth = Math.Max(catalog.MaximumCompressionDepth, depth + 1);
            string childSource = $"{source}/0x{start:X}";
            catalog.CompressionSections.Add(new(childSource, decoded.Length, Convert.ToHexStringLower(SHA256.HashData(decoded))));
            Scan(decoded, childSource, depth + 1, catalog);
        }
    }
}
