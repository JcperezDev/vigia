using System.Text;

namespace BiosIfr;

public sealed record StringTable(string Language, IReadOnlyDictionary<int, string> Strings);

public static class HiiStrings
{
    public static StringTable Parse(ReadOnlySpan<byte> package)
    {
        BinaryData.Require(package, 0, 47);
        if (package[3] != 4 || BinaryData.U24(package, 0) != package.Length)
            throw new InvalidDataException("Paquete de textos HII inválido.");
        uint headerSize = BinaryData.U32(package, 4), infoOffset = BinaryData.U32(package, 8);
        if (headerSize < 47 || infoOffset < headerSize || infoOffset >= package.Length)
            throw new InvalidDataException("Desplazamiento HII inválido.");
        string language = BinaryData.AsciiZ(package[..(int)headerSize], 46);
        Dictionary<int, string> strings = [];
        int position = (int)infoOffset, id = 1;
        var bytes = package.ToArray();
        byte Read()
        {
            BinaryData.Require(bytes, position, 1);
            return bytes[position++];
        }
        ushort Read16()
        {
            ushort value = BinaryData.U16(bytes, position);
            position += 2;
            return value;
        }
        string Ucs2()
        {
            int start = position;
            while (Read16() != 0) { }
            return Encoding.Unicode.GetString(bytes, start, position - start - 2);
        }
        string ScsuAscii()
        {
            List<byte> value = [];
            byte b;
            while ((b = Read()) != 0)
            {
                if (b >= 0x80 || (b < 0x20 && b is not (9 or 10 or 13)))
                    throw new InvalidDataException("Texto SCSU fuera del subconjunto ASCII admitido.");
                value.Add(b);
            }
            return Encoding.ASCII.GetString(value.ToArray());
        }
        void Add(string value)
        {
            if (id > ushort.MaxValue) throw new InvalidDataException("Demasiados identificadores HII.");
            strings.Add(id++, value);
        }
        while (position < bytes.Length)
        {
            int start = position;
            byte code = Read();
            switch (code)
            {
                case 0: return new StringTable(language, strings);
                case 0x10: Add(ScsuAscii()); break;
                case 0x11: Read(); Add(ScsuAscii()); break;
                case 0x12: case 0x13: case 0x16: case 0x17:
                    if (code is 0x13 or 0x17) Read();
                    int count = Read16();
                    for (int i = 0; i < count; i++) Add(code is 0x12 or 0x13 ? ScsuAscii() : Ucs2());
                    break;
                case 0x14: Add(Ucs2()); break;
                case 0x15: Read(); Add(Ucs2()); break;
                case 0x20:
                    int reference = Read16();
                    if (!strings.TryGetValue(reference, out string? original)) throw new InvalidDataException("Duplicado HII sin texto de origen.");
                    Add(original);
                    break;
                case 0x21: id += Read16(); break;
                case 0x22: id += Read(); break;
                case 0x30: case 0x31: case 0x32:
                    Read(); // Tipo de extensión.
                    int fieldSize = code == 0x30 ? 1 : code == 0x31 ? 2 : 4;
                    uint length = fieldSize == 1 ? Read() : fieldSize == 2 ? Read16() : BinaryData.U32(bytes, position);
                    if (fieldSize == 4) position += 4;
                    if (length < 2 + fieldSize || length > (uint)(bytes.Length - start))
                        throw new InvalidDataException("Extensión HII inválida.");
                    position = start + (int)length;
                    break;
                case 0x40:
                    BinaryData.Require(bytes, position, 7);
                    position += 7;
                    Ucs2();
                    break;
                default: throw new InvalidDataException($"Bloque de texto HII no admitido: 0x{code:X2}.");
            }
            if (id > ushort.MaxValue + 1) throw new InvalidDataException("Salto HII fuera de rango.");
        }
        throw new InvalidDataException("Paquete de textos HII sin END.");
    }
}
