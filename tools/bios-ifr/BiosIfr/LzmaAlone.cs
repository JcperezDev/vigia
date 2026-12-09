using System.Buffers.Binary;

namespace BiosIfr;

/// <summary>Decodificador administrado del formato LZMA alone: propiedades, longitud y range coder.
/// No ejecuta el contenido. El historial es la propia salida; las distancias se validan contra el diccionario.</summary>
public static class LzmaAlone
{
    public const int DefaultLimit = 128 * 1024 * 1024;

    public static byte[] Decode(ReadOnlySpan<byte> input, int maximumOutput = DefaultLimit)
    {
        if (input.Length < 18 || maximumOutput < 1) throw new InvalidDataException("Cabecera LZMA truncada o límite inválido.");
        int prop = input[0];
        if (prop >= 9 * 5 * 5) throw new InvalidDataException("Propiedades LZMA inválidas.");
        int lc = prop % 9, rest = prop / 9, lp = rest % 5, pb = rest / 5;
        uint dictionary = Math.Max(4096u, BinaryPrimitives.ReadUInt32LittleEndian(input[1..]));
        ulong length = BinaryPrimitives.ReadUInt64LittleEndian(input[5..]);
        bool unknownLength = length == ulong.MaxValue;
        if (!unknownLength && length > (ulong)maximumOutput) throw new InvalidDataException("Salida LZMA supera el límite.");
        var output = new List<byte>(unknownLength ? Math.Min(maximumOutput, 65536) : (int)length);
        var range = new RangeDecoder(input[13..].ToArray());
        var match = Probabilities(12 * 16);
        var rep = Probabilities(12);
        var repG0 = Probabilities(12);
        var repG1 = Probabilities(12);
        var repG2 = Probabilities(12);
        var rep0Long = Probabilities(12 * 16);
        var literal = Probabilities(0x300 << (lc + lp));
        var slots = Probabilities(4 * 64);
        var distances = Probabilities(114);
        var align = Probabilities(16);
        var normalLength = new LengthDecoder();
        var repeatLength = new LengthDecoder();
        uint state = 0, r0 = 0, r1 = 0, r2 = 0, r3 = 0;
        int positionMask = (1 << pb) - 1;
        bool ended = false;

        byte History(uint distance)
        {
            if (distance >= (uint)output.Count || distance >= dictionary)
                throw new InvalidDataException("Distancia LZMA fuera del historial.");
            return output[output.Count - (int)distance - 1];
        }
        void Put(byte value)
        {
            if (output.Count >= maximumOutput || (!unknownLength && (ulong)output.Count >= length))
                throw new InvalidDataException("Longitud LZMA excedida.");
            output.Add(value);
        }

        while (unknownLength || (ulong)output.Count < length)
        {
            int posState = output.Count & positionMask;
            int stateIndex = (int)state * 16 + posState;
            if (range.Bit(match, stateIndex) == 0)
            {
                byte previous = output.Count == 0 ? (byte)0 : output[^1];
                int context = ((output.Count & ((1 << lp) - 1)) << lc) + (previous >> (8 - lc));
                int start = context * 0x300;
                uint symbol = 1;
                if (state >= 7)
                {
                    uint matchByte = History(r0);
                    do
                    {
                        uint matchBit = (matchByte >> 7) & 1;
                        matchByte <<= 1;
                        uint bit = range.Bit(literal, start + (int)((1 + matchBit) * 256 + symbol));
                        symbol = (symbol << 1) | bit;
                        if (matchBit != bit) break;
                    } while (symbol < 256);
                }
                while (symbol < 256) symbol = (symbol << 1) | range.Bit(literal, start + (int)symbol);
                Put((byte)symbol);
                state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
                continue;
            }
            uint count;
            if (range.Bit(rep, (int)state) != 0)
            {
                if (range.Bit(repG0, (int)state) == 0)
                {
                    if (range.Bit(rep0Long, stateIndex) == 0)
                    {
                        Put(History(r0));
                        state = state < 7 ? 9u : 11u;
                        continue;
                    }
                }
                else
                {
                    uint distance;
                    if (range.Bit(repG1, (int)state) == 0) distance = r1;
                    else
                    {
                        if (range.Bit(repG2, (int)state) == 0) distance = r2;
                        else { distance = r3; r3 = r2; }
                        r2 = r1;
                    }
                    r1 = r0;
                    r0 = distance;
                }
                count = repeatLength.Decode(range, posState) + 2;
                state = state < 7 ? 8u : 11u;
            }
            else
            {
                r3 = r2; r2 = r1; r1 = r0;
                count = normalLength.Decode(range, posState) + 2;
                state = state < 7 ? 7u : 10u;
                uint slot = range.Tree(slots, (int)Math.Min(count - 2, 3) * 64, 6);
                if (slot < 4) r0 = slot;
                else
                {
                    int bits = (int)(slot >> 1) - 1;
                    r0 = (2 | (slot & 1)) << bits;
                    if (slot < 14) r0 += range.ReverseTree(distances, (int)r0 - (int)slot - 1, bits);
                    else
                    {
                        r0 += range.Direct(bits - 4) << 4;
                        r0 += range.ReverseTree(align, 0, 4);
                        if (r0 == uint.MaxValue) { ended = true; break; }
                    }
                }
            }
            for (uint i = 0; i < count; i++) Put(History(r0));
        }
        if (unknownLength ? !ended : (ulong)output.Count != length)
            throw new InvalidDataException("Fin prematuro de LZMA.");
        return output.ToArray();
    }

    private static ushort[] Probabilities(int count)
    {
        var result = new ushort[count];
        Array.Fill(result, (ushort)1024);
        return result;
    }

    private sealed class RangeDecoder
    {
        private readonly byte[] data;
        private int position;
        private uint range = uint.MaxValue, code;
        public RangeDecoder(byte[] bytes)
        {
            data = bytes;
            if (Read() != 0) throw new InvalidDataException("Inicio del range coder inválido.");
            for (int i = 0; i < 4; i++) code = (code << 8) | Read();
        }
        private byte Read() => position < data.Length ? data[position++] : throw new InvalidDataException("LZMA truncado.");
        private void Normalize()
        {
            if (range < (1u << 24)) { range <<= 8; code = (code << 8) | Read(); }
        }
        public uint Bit(ushort[] probabilities, int index)
        {
            uint probability = probabilities[index];
            uint bound = (range >> 11) * probability;
            uint bit;
            if (code < bound)
            {
                range = bound;
                probabilities[index] = (ushort)(probability + ((2048 - probability) >> 5));
                bit = 0;
            }
            else
            {
                range -= bound; code -= bound;
                probabilities[index] = (ushort)(probability - (probability >> 5));
                bit = 1;
            }
            Normalize();
            return bit;
        }
        public uint Tree(ushort[] probabilities, int start, int bits)
        {
            uint symbol = 1;
            for (int i = 0; i < bits; i++) symbol = (symbol << 1) | Bit(probabilities, start + (int)symbol);
            return symbol - (1u << bits);
        }
        public uint ReverseTree(ushort[] probabilities, int start, int bits)
        {
            uint symbol = 1, value = 0;
            for (int i = 0; i < bits; i++)
            {
                uint bit = Bit(probabilities, start + (int)symbol);
                symbol = (symbol << 1) | bit;
                value |= bit << i;
            }
            return value;
        }
        public uint Direct(int bits)
        {
            uint value = 0;
            for (int i = 0; i < bits; i++)
            {
                range >>= 1;
                uint bit = code >= range ? 1u : 0u;
                if (bit != 0) code -= range;
                value = (value << 1) | bit;
                Normalize();
            }
            return value;
        }
    }

    private sealed class LengthDecoder
    {
        private readonly ushort[] choice = Probabilities(2), low = Probabilities(16 * 8), mid = Probabilities(16 * 8), high = Probabilities(256);
        public uint Decode(RangeDecoder range, int state)
        {
            if (range.Bit(choice, 0) == 0) return range.Tree(low, state * 8, 3);
            if (range.Bit(choice, 1) == 0) return 8 + range.Tree(mid, state * 8, 3);
            return 16 + range.Tree(high, 0, 8);
        }
    }
}
