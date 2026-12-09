namespace BiosIfr;

public sealed class EvaluationContext
{
    private readonly FormSet formSet;
    private readonly byte[]? setup;
    private readonly IReadOnlyDictionary<string, byte[]>? others;
    private readonly Dictionary<ushort, Question[]> questions;
    // others: otras variables del firmware (solo lectura) por OtherKey; deciden qué menús muestra la placa.
    public EvaluationContext(FormSet formSet, byte[]? setup, IReadOnlyDictionary<string, byte[]>? others = null)
    {
        this.formSet = formSet;
        this.setup = setup;
        this.others = others;
        questions = formSet.Questions.GroupBy(q => q.Id).ToDictionary(g => g.Key, g => g.ToArray());
    }

    public ulong? ReadQuestion(ushort id)
    {
        if (!questions.TryGetValue(id, out var candidates) || candidates.Length != 1) return null;
        var q = candidates[0];
        return q.ComputedValue ? null : ReadStore(q.VarStoreId, q.Offset, q.Size);
    }

    public ulong? ReadStore(ushort id, int offset, int size)
    {
        var stores = formSet.VarStores.Where(v => v.Id == id).ToArray();
        if (stores.Length != 1 || size is not (1 or 2 or 4 or 8)) return null;
        byte[]? bytes = SetupIdentity.Matches(stores[0]) ? setup
            : stores[0].Kind == "buffer" && others is not null && others.TryGetValue(OtherKey(stores[0]), out var other) ? other : null;
        if (bytes is null || offset < 0 || offset > stores[0].Size - size || offset > bytes.Length - size) return null;
        return BinaryData.Unsigned(bytes, offset, size);
    }

    public static string OtherKey(VarStore store) => store.Name + "|" + store.Guid.ToString("D");

    public bool? EvaluateBoolean(Expression expression)
    {
        var value = EvaluateTyped(expression);
        // IFR distingue booleanos de enteros. No convertir constantes enteras aisladas por conjetura.
        return value is { Boolean: true } v ? v.Number != 0 : null;
    }

    public ulong? Evaluate(Expression expression) => EvaluateTyped(expression)?.Number;

    private readonly record struct IfrValue(ulong Number, bool Boolean = false);

    private IfrValue? QuestionValue(ushort id)
    {
        ulong? value = ReadQuestion(id);
        if (value is null) return null;
        bool boolean = questions[id][0].Kind == "CheckBox";
        return new IfrValue(boolean ? value == 0 ? 0ul : 1ul : value.Value, boolean);
    }

    private IfrValue? EvaluateTyped(Expression expression)
    {
        var args = expression.Args ?? [];
        IfrValue? A(int i) => i < args.Length ? EvaluateTyped(args[i]) : null;
        IfrValue Bool(bool value) => new(value ? 1ul : 0ul, true);
        IfrValue? Compare(Func<ulong, ulong, bool> compare, bool allowBoolean = true)
        {
            IfrValue? a = A(0), b = A(1);
            return a is null || b is null || a.Value.Boolean != b.Value.Boolean || (!allowBoolean && a.Value.Boolean)
                ? null : Bool(compare(a.Value.Number, b.Value.Number));
        }
        switch (expression.Op)
        {
            case "Uint8": case "Uint16": case "Uint32": case "Uint64":
            case "Zero": case "One": case "Ones": return expression.Value is ulong number ? new(number) : null;
            case "True": case "False": return expression.Value is ulong boolean ? Bool(boolean != 0) : null;
            case "QuestionRef1": return expression.QuestionId is ushort q ? QuestionValue(q) : null;
            case "Get":
                ulong? stored = expression.VarStoreId is ushort id && expression.Offset is int offset && expression.Size is int size
                    ? ReadStore(id, offset, size) : null;
                return stored is ulong data ? expression.Type == 4 ? Bool(data != 0) : new(data) : null;
            case "EqIdVal":
                if (expression.QuestionId is not ushort qid) return null;
                var value = QuestionValue(qid);
                return value is null || value.Value.Boolean || expression.Value is null ? null : Bool(value.Value.Number == expression.Value);
            case "EqIdId": case "Equal": return Compare((a, b) => a == b);
            case "NotEqual": return Compare((a, b) => a != b);
            case "GreaterThan": return Compare((a, b) => a > b, false);
            case "GreaterEqual": return Compare((a, b) => a >= b, false);
            case "LessThan": return Compare((a, b) => a < b, false);
            case "LessEqual": return Compare((a, b) => a <= b, false);
            case "EqIdValList":
                if (expression.QuestionId is not ushort listId) return null;
                var listValue = QuestionValue(listId);
                return listValue is null || listValue.Value.Boolean || expression.Values is null ? null : Bool(expression.Values.Contains(listValue.Value.Number));
            case "Not": return A(0) is { Boolean: true } negated ? Bool(negated.Number == 0) : null;
            case "And":
            {
                var a = A(0); var b = A(1);
                return a is { Boolean: true } av && b is { Boolean: true } bv ? Bool(av.Number != 0 && bv.Number != 0) : null;
            }
            case "Or":
            {
                var a = A(0); var b = A(1);
                return a is { Boolean: true } av && b is { Boolean: true } bv ? Bool(av.Number != 0 || bv.Number != 0) : null;
            }
            default: return null;
        }
    }
}

internal static class Expressions
{
    public static Expression Parse(IfrNode root)
    {
        var tokens = IfrTree.Descendants([root]).ToList();
        Stack<Expression> stack = new();
        Expression Pop() => stack.Count > 0 ? stack.Pop() : throw new InvalidDataException("Pila de expresión IFR incompleta.");
        string raw = Convert.ToHexString(tokens.SelectMany(t => t.Data).ToArray());
        try
        {
            foreach (var token in tokens)
            {
                var b = token.Data;
                ushort U(int p) => BinaryData.U16(b, p);
                Expression Q(ushort id) => new("QuestionRef1", QuestionId: id);
                Expression Constant(string name, int size) => new(name, BinaryData.Unsigned(b, 2, size));
                Expression Binary(string name)
                {
                    Expression right = Pop(), left = Pop();
                    return new(name, Args: [left, right]);
                }
                Expression expr;
                switch (token.Code)
                {
                    case 0x12: expr = new("EqIdVal", U(4), U(2)); break;
                    case 0x13: expr = new("EqIdId", Args: [Q(U(2)), Q(U(4))]); break;
                    case 0x14:
                        int count = U(4);
                        BinaryData.Require(b, 6, count * 2);
                        expr = new("EqIdValList", QuestionId: U(2), Values: Enumerable.Range(0, count).Select(i => (ulong)U(6 + i * 2)).ToArray());
                        break;
                    case 0x15: expr = Binary("And"); break;
                    case 0x16: expr = Binary("Or"); break;
                    case 0x17: expr = new("Not", Args: [Pop()]); break;
                    case 0x2b:
                        BinaryData.Require(b, 6, 1);
                        expr = new("Get", VarStoreId: U(2), Offset: U(4), Size: BinaryData.NumericSize(b[6]), Type: b[6]); break;
                    case 0x2f: expr = Binary("Equal"); break;
                    case 0x30: expr = Binary("NotEqual"); break;
                    case 0x31: expr = Binary("GreaterThan"); break;
                    case 0x32: expr = Binary("GreaterEqual"); break;
                    case 0x33: expr = Binary("LessThan"); break;
                    case 0x34: expr = Binary("LessEqual"); break;
                    case 0x40: expr = Q(U(2)); break;
                    case 0x42: expr = Constant("Uint8", 1); break;
                    case 0x43: expr = Constant("Uint16", 2); break;
                    case 0x44: expr = Constant("Uint32", 4); break;
                    case 0x45: expr = Constant("Uint64", 8); break;
                    case 0x46: expr = new("True", 1); break;
                    case 0x47: expr = new("False", 0); break;
                    case 0x52: expr = new("Zero", 0); break;
                    case 0x53: expr = new("One", 1); break;
                    case 0x54: expr = new("Ones", ulong.MaxValue); break;
                    default: return new("Unknown", Args: stack.Reverse().ToArray(), Raw: raw);
                }
                stack.Push(expr);
            }
            return stack.Count == 1 ? stack.Pop() : new("Unknown", Args: stack.Reverse().ToArray(), Raw: raw);
        }
        catch (InvalidDataException) { return new("Unknown", Raw: raw); }
    }
}
