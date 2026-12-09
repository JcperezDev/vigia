using System.Buffers.Binary;
using System.Text;

namespace BiosIfr;

internal static class BinaryData
{
    public static void Require(ReadOnlySpan<byte> bytes, int offset, int length)
    {
        if (offset < 0 || length < 0 || offset > bytes.Length - length)
            throw new InvalidDataException("Estructura binaria truncada o longitud inválida.");
    }
    public static ushort U16(ReadOnlySpan<byte> b, int p) { Require(b, p, 2); return BinaryPrimitives.ReadUInt16LittleEndian(b[p..]); }
    public static uint U24(ReadOnlySpan<byte> b, int p) { Require(b, p, 3); return (uint)(b[p] | b[p + 1] << 8 | b[p + 2] << 16); }
    public static uint U32(ReadOnlySpan<byte> b, int p) { Require(b, p, 4); return BinaryPrimitives.ReadUInt32LittleEndian(b[p..]); }
    public static ulong Unsigned(ReadOnlySpan<byte> b, int p, int size)
    {
        if (size is not (1 or 2 or 4 or 8)) throw new InvalidDataException("Tamaño numérico no admitido.");
        Require(b, p, size);
        ulong value = 0;
        for (int i = 0; i < size; i++) value |= (ulong)b[p + i] << (8 * i);
        return value;
    }
    public static string AsciiZ(ReadOnlySpan<byte> b, int p)
    {
        Require(b, p, 1);
        int end = b[p..].IndexOf((byte)0);
        if (end < 0) throw new InvalidDataException("Cadena ASCII sin terminador.");
        return Encoding.ASCII.GetString(b.Slice(p, end));
    }
    public static int NumericSize(byte type) => type switch { 0 => 1, 1 => 2, 2 => 4, 3 => 8, 4 => 1, _ => 0 };
}

internal sealed record IfrNode(byte Code, byte[] Data, List<IfrNode> Children);

internal static class IfrTree
{
    public static (List<IfrNode> Nodes, int Operations) Parse(ReadOnlySpan<byte> data)
    {
        int position = 0, operations = 0;
        var nodes = ParseLevel(data, ref position, ref operations, 0, false);
        return (nodes, operations);
    }
    private static List<IfrNode> ParseLevel(ReadOnlySpan<byte> data, ref int position, ref int operations, int depth, bool scoped)
    {
        if (depth > 256) throw new InvalidDataException("IFR excede la profundidad máxima.");
        List<IfrNode> nodes = [];
        while (position < data.Length)
        {
            BinaryData.Require(data, position, 2);
            byte code = data[position], header = data[position + 1];
            int length = header & 0x7f;
            if (length < 2 || code > 0x64) throw new InvalidDataException("Cabecera IFR inválida.");
            BinaryData.Require(data, position, length);
            byte[] raw = data.Slice(position, length).ToArray();
            position += length;
            operations++;
            if (code == 0x29)
            {
                if (!scoped || length != 2 || (header & 0x80) != 0) throw new InvalidDataException("END IFR sin ámbito válido.");
                return nodes;
            }
            List<IfrNode> children = (header & 0x80) != 0 ? ParseLevel(data, ref position, ref operations, depth + 1, true) : [];
            nodes.Add(new IfrNode(code, raw, children));
        }
        if (scoped) throw new InvalidDataException("Ámbito IFR sin END.");
        return nodes;
    }
    public static IEnumerable<IfrNode> Descendants(IEnumerable<IfrNode> nodes)
    {
        foreach (var n in nodes)
        {
            yield return n;
            foreach (var child in Descendants(n.Children)) yield return child;
        }
    }
}
