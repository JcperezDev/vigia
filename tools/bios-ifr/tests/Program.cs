using System.Buffers.Binary;
using System.Text;
using BiosIfr;

List<(string Name, Action Run)> tests = [];
void Test(string name, Action test) => tests.Add((name, test));
static void Check(bool value, string message = "Aserción incumplida")
{
    if (!value) throw new Exception(message);
}
static void Equal<T>(T expected, T actual)
{
    if (!EqualityComparer<T>.Default.Equals(expected, actual)) throw new Exception($"Esperado: {expected}; recibido: {actual}");
}
static void Reject(Action action)
{
    try { action(); }
    catch (InvalidDataException) { return; }
    throw new Exception("La entrada inválida fue aceptada.");
}

byte[] dump = new byte[64];
dump[0] = 1; dump[1] = 2;
BinaryPrimitives.WriteUInt16LittleEndian(dump.AsSpan(2), 0x1234);
BinaryPrimitives.WriteUInt32LittleEndian(dump.AsSpan(4), 0x89abcdef);
BinaryPrimitives.WriteUInt64LittleEndian(dump.AsSpan(8), 0xfedcba9876543210);
dump[16] = 1;
if (args.Length == 2 && args[0] == "--fixture")
{
    Directory.CreateDirectory(args[1]);
    File.WriteAllBytes(Path.Combine(args[1], "imagen.bin"), Fixture.Join(Fixture.FormsPackage(), Fixture.StringsFromDictionary()));
    File.WriteAllBytes(Path.Combine(args[1], "setup.bin"), dump);
    return 0;
}

void Operator(string name, string ast, byte[] expression, bool withDump, ulong? expected, bool booleanResult = true)
{
    Test($"Operador {name}", () =>
    {
        var catalog = Fixture.Catalog(Fixture.Scope(0x0a, [], expression, Fixture.Numeric(100, 8, 32, 1)));
        var f = catalog.FormSets.Single();
        var question = f.Questions.Single(q => q.Id == 100);
        var condition = question.Conditions.Single();
        Equal(ast, condition.Expression.Op);
        Equal(expected, new EvaluationContext(f, withDump ? dump : null).Evaluate(condition.Expression));
        Equal(expected is null || !booleanResult ? "desconocido" : expected == 0 ? "si" : "no", catalog.ReadSettings(withDump ? dump : null).Single(s => s.QuestionId == 100).Visible);
    });
}

Operator("EqIdVal verdadero", "EqIdVal", Fixture.Op(0x12, Fixture.U16(1), Fixture.U16(1)), true, 1);
Operator("EqIdVal falso", "EqIdVal", Fixture.Op(0x12, Fixture.U16(1), Fixture.U16(2)), true, 0);
Operator("EqIdVal sin dump", "EqIdVal", Fixture.Op(0x12, Fixture.U16(1), Fixture.U16(1)), false, null);
Operator("EqIdId verdadero", "EqIdId", Fixture.Op(0x13, Fixture.U16(1), Fixture.U16(1)), true, 1);
Operator("EqIdId falso", "EqIdId", Fixture.Op(0x13, Fixture.U16(1), Fixture.U16(2)), true, 0);
Operator("EqIdValList contiene", "EqIdValList", Fixture.Op(0x14, Fixture.U16(2), Fixture.U16(3), Fixture.U16(1), Fixture.U16(2), Fixture.U16(3)), true, 1);
Operator("EqIdValList no contiene", "EqIdValList", Fixture.Op(0x14, Fixture.U16(2), Fixture.U16(2), Fixture.U16(3), Fixture.U16(4)), true, 0);
Operator("And verdadero", "And", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x46), Fixture.Op(0x15)), false, 1);
Operator("And falso", "And", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x47), Fixture.Op(0x15)), false, 0);
Operator("And desconocido", "And", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(1)), Fixture.Op(0x46), Fixture.Op(0x15)), false, null);
Operator("And falso y desconocido", "And", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(1)), Fixture.Op(0x47), Fixture.Op(0x15)), false, null);
Operator("Or verdadero", "Or", Fixture.Expression(Fixture.Op(0x47), Fixture.Op(0x46), Fixture.Op(0x16)), false, 1);
Operator("Or falso", "Or", Fixture.Expression(Fixture.Op(0x47), Fixture.Op(0x47), Fixture.Op(0x16)), false, 0);
Operator("Or desconocido", "Or", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(1)), Fixture.Op(0x47), Fixture.Op(0x16)), false, null);
Operator("Or verdadero y desconocido", "Or", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(1)), Fixture.Op(0x46), Fixture.Op(0x16)), false, null);
Operator("Not verdadero", "Not", Fixture.Expression(Fixture.Op(0x47), Fixture.Op(0x17)), false, 1);
Operator("Not falso", "Not", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x17)), false, 0);
Operator("Not desconocido", "Not", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(1)), Fixture.Op(0x17)), false, null);
Operator("True", "True", Fixture.Op(0x46), false, 1);
Operator("False", "False", Fixture.Op(0x47), false, 0);
Operator("QuestionRef1", "QuestionRef1", Fixture.Op(0x40, Fixture.U16(3)), true, 0x1234, false);
Operator("QuestionRef1 ausente", "QuestionRef1", Fixture.Op(0x40, Fixture.U16(999)), true, null);
Operator("Uint8", "Uint8", Fixture.Op(0x42, [0xab]), false, 0xab, false);
Operator("Uint16", "Uint16", Fixture.Op(0x43, Fixture.U16(0xabcd)), false, 0xabcd, false);
Operator("Uint32", "Uint32", Fixture.Op(0x44, Fixture.Number(0x89abcdef, 4)), false, 0x89abcdef, false);
Operator("Uint64 sin pérdida", "Uint64", Fixture.Op(0x45, Fixture.Number(0xfedcba9876543210, 8)), false, 0xfedcba9876543210, false);
Operator("Equal 0x2F verdadero", "Equal", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(5)), Fixture.Op(0x45, Fixture.Number(0xfedcba9876543210, 8)), Fixture.Op(0x2f)), true, 1);
Operator("Equal 0x2F falso", "Equal", Fixture.Expression(Fixture.Op(0x45, Fixture.Number(0xfedcba9876543210, 8)), Fixture.Op(0x45, Fixture.Number(0xfedcba9876543211, 8)), Fixture.Op(0x2f)), false, 0);
Operator("Equal desconocido", "Equal", Fixture.Expression(Fixture.Op(0x40, Fixture.U16(5)), Fixture.Op(0x45, Fixture.Number(1, 8)), Fixture.Op(0x2f)), false, null);
Operator("NotEqual verdadero", "NotEqual", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x42, [2]), Fixture.Op(0x30)), false, 1);
Operator("NotEqual falso", "NotEqual", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x42, [1]), Fixture.Op(0x30)), false, 0);
Operator("Zero", "Zero", Fixture.Op(0x52), false, 0, false);
Operator("One", "One", Fixture.Op(0x53), false, 1, false);
Operator("Ones", "Ones", Fixture.Op(0x54), false, ulong.MaxValue, false);
Operator("Get Setup", "Get", Fixture.Op(0x2b, Fixture.U16(1), Fixture.U16(2), [1]), true, 0x1234, false);
Operator("Get otro almacén", "Get", Fixture.Op(0x2b, Fixture.U16(2), Fixture.U16(2), [1]), true, null);
Operator("Opcode desconocido", "Unknown", Fixture.Op(0x55), true, null);
Operator("Pila incompleta", "Unknown", Fixture.Op(0x2f), true, null);
Operator("Lista truncada", "Unknown", Fixture.Op(0x14, Fixture.U16(1), Fixture.U16(4), Fixture.U16(1)), true, null);
Operator("Operandos sobrantes", "Unknown", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x47)), true, null);
Operator("Equal tipos incompatibles", "Equal", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x42, [1]), Fixture.Op(0x2f)), true, null);
Operator("Equal booleanos", "Equal", Fixture.Expression(Fixture.Op(0x46), Fixture.Op(0x40, Fixture.U16(6)), Fixture.Op(0x2f)), true, 1);
Operator("Not de entero no es booleano", "Not", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x17)), true, null);
Operator("Get booleano", "Get", Fixture.Op(0x2b, Fixture.U16(1), Fixture.U16(16), [4]), true, 1);
Operator("EqIdVal de booleano no convierte implícitamente", "EqIdVal", Fixture.Op(0x12, Fixture.U16(6), Fixture.U16(1)), true, null);
Operator("GreaterThan verdadero", "GreaterThan", Fixture.Expression(Fixture.Op(0x42, [2]), Fixture.Op(0x42, [1]), Fixture.Op(0x31)), false, 1);
Operator("GreaterThan falso", "GreaterThan", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x42, [2]), Fixture.Op(0x31)), false, 0);
Operator("GreaterEqual igualdad", "GreaterEqual", Fixture.Expression(Fixture.Op(0x42, [2]), Fixture.Op(0x42, [2]), Fixture.Op(0x32)), false, 1);
Operator("GreaterEqual falso", "GreaterEqual", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x42, [2]), Fixture.Op(0x32)), false, 0);
Operator("LessThan verdadero", "LessThan", Fixture.Expression(Fixture.Op(0x42, [1]), Fixture.Op(0x42, [2]), Fixture.Op(0x33)), false, 1);
Operator("LessThan falso", "LessThan", Fixture.Expression(Fixture.Op(0x42, [2]), Fixture.Op(0x42, [1]), Fixture.Op(0x33)), false, 0);
Operator("LessEqual igualdad", "LessEqual", Fixture.Expression(Fixture.Op(0x42, [2]), Fixture.Op(0x42, [2]), Fixture.Op(0x34)), false, 1);
Operator("LessEqual falso", "LessEqual", Fixture.Expression(Fixture.Op(0x42, [2]), Fixture.Op(0x42, [1]), Fixture.Op(0x34)), false, 0);
Operator("Comparación relacional no acepta booleanos", "LessThan", Fixture.Expression(Fixture.Op(0x47), Fixture.Op(0x46), Fixture.Op(0x33)), false, null);

Test("Preguntas: nombres, ayuda, forms, opciones, tamaños y valores", () =>
{
    var c = Fixture.Catalog();
    var s = c.ReadSettings(dump);
    Equal(6, s.Count);
    Equal("Toggle", s[0].Name); Equal("Synthetic help", s[0].Help); Equal("Synthetic form", s[0].Form);
    Equal("OneOf", s[0].Kind); Equal(1, s[0].Size); Equal((ulong?)1, s[0].Current); Equal("Enabled", s[0].CurrentText);
    Equal("Disabled", s[0].Options[0].Text); Equal((ulong?)0, s[0].Options[0].Value);
    Equal((ulong?)1, s[0].Defaults.Single().Value);
    Equal((ulong?)2, s[1].Current);
    Equal(2, s[2].Size); Equal((ulong?)0x1234, s[2].Current);
    Equal(4, s[3].Size); Equal((ulong?)0x89abcdef, s[3].Current);
    Equal(8, s[4].Size); Equal((ulong?)0xfedcba9876543210, s[4].Current);
    Equal("CheckBox", s[5].Kind); Equal((ulong?)1, s[5].Current); Equal((ulong?)1, s[5].Defaults.Single().Value);
    Equal((ulong?)0, s[4].Minimum); Equal((ulong?)ulong.MaxValue, s[4].Maximum); Equal((ulong?)1, s[4].Step);
    Check(c.ReadSettings().All(x => x.Current is null));
});
Test("DEFAULT explícito y opción manufacturing", () =>
{
    var c = Fixture.Catalog(Fixture.Numeric(100, 8, 32, 2, Fixture.Op(0x5b, Fixture.U16(0), [1], Fixture.Number(0xbeef, 2))),
        Fixture.OneOf(101, 8, 34, Fixture.Op(9, Fixture.U16(6), [0x20, 0, 1])));
    var s = c.ReadSettings();
    Equal((ulong?)0xbeef, s.Single(x => x.QuestionId == 100).Defaults.Single().Value);
    var d = s.Single(x => x.QuestionId == 101).Defaults.Single();
    Equal((ushort)1, d.Id); Equal((ulong?)1, d.Value);
});
Test("SuppressIf: oculta solo su ámbito", () =>
{
    var c = Fixture.Catalog(Fixture.Scope(0x0a, [], Fixture.Op(0x46), Fixture.Numeric(100, 8, 32, 1)), Fixture.Numeric(101, 8, 33, 1));
    Equal("no", c.ReadSettings().Single(s => s.QuestionId == 100).Visible);
    Equal("si", c.ReadSettings().Single(s => s.QuestionId == 101).Visible);
});
Test("Árbol postfijo y condiciones anidadas", () =>
{
    var expr = Fixture.Expression(Fixture.Op(0x12, Fixture.U16(1), Fixture.U16(1)), Fixture.Op(0x47), Fixture.Op(0x17), Fixture.Op(0x15));
    var c = Fixture.Catalog(Fixture.Scope(0x0a, [], expr,
        Fixture.Scope(0x19, [], Fixture.Op(0x47), Fixture.Numeric(100, 8, 32, 1))));
    var s = c.ReadSettings(dump).Single(s => s.QuestionId == 100);
    Equal(2, s.Conditions.Length); Equal("And", s.Conditions[0].Expression.Op);
    Equal("Not", s.Conditions[0].Expression.Args![1].Op); Equal("no", s.Visible);
});
Test("GrayOutIf sigue visible y no seleccionable", () =>
{
    var s = Fixture.Catalog(Fixture.Scope(0x19, [], Fixture.Op(0x46), Fixture.Numeric(100, 8, 32, 1)))
        .ReadSettings().Single(s => s.QuestionId == 100);
    Equal("si", s.Visible); Equal("no", s.Selectable);
});
Test("GrayOutIf desconocido conserva incertidumbre", () =>
{
    var s = Fixture.Catalog(Fixture.Scope(0x19, [], Fixture.Op(0x40, Fixture.U16(1)), Fixture.Numeric(100, 8, 32, 1)))
        .ReadSettings().Single(s => s.QuestionId == 100);
    Equal("desconocido", s.Visible); Equal("desconocido", s.Selectable);
});
Test("Una condición desconocida conserva visible desconocido aunque otra oculte", () =>
{
    var c = Fixture.Catalog(Fixture.Scope(0x0a, [], Fixture.Op(0x46),
        Fixture.Scope(0x0a, [], Fixture.Op(0x40, Fixture.U16(1)), Fixture.Numeric(100, 8, 32, 1))));
    Equal("desconocido", c.ReadSettings().Single(x => x.QuestionId == 100).Visible);
});
Test("DisableIf verdadero y falso", () =>
{
    var s = Fixture.Catalog(Fixture.Scope(0x1e, [], Fixture.Op(0x46), Fixture.Numeric(100, 8, 32, 1)),
        Fixture.Scope(0x1e, [], Fixture.Op(0x47), Fixture.Numeric(101, 8, 33, 1))).ReadSettings();
    Equal("no", s.Single(x => x.QuestionId == 100).Visible); Equal("si", s.Single(x => x.QuestionId == 101).Visible);
});
Test("Condición de form heredada y restauración de ámbito", () =>
{
    var c = new Catalog();
    c.FormSets.AddRange(IfrParser.ParsePackage(Fixture.FormsPackage(
        Fixture.Scope(0x0a, [], Fixture.Op(0x46), Fixture.Scope(1, Fixture.Join(Fixture.U16(2), Fixture.U16(2)), Fixture.Numeric(100, 8, 32, 1)))), Fixture.Texts));
    var s = c.ReadSettings().Single(x => x.QuestionId == 100);
    Equal("no", s.Visible); Equal((ushort)2, s.FormId);
});
Test("Duplicados: offsets diferentes; no se fusionan familias", () =>
{
    var s = Fixture.Catalog(Fixture.Numeric(100, 7, 32, 1), Fixture.Numeric(101, 7, 33, 1), Fixture.Numeric(102, 7, 32, 1)).ReadSettings();
    var a = s.Single(x => x.QuestionId == 100);
    Equal(1, a.Dupes.Length); Equal(33, a.Dupes[0].Offset);
    Equal(2, s.Single(x => x.QuestionId == 101).Dupes.Length);
});
Test("Un prompt vacío no cuenta como nombre de CPU repetido", () =>
{
    var s = Fixture.Catalog(Fixture.Numeric(100, 0, 32, 1), Fixture.Numeric(101, 0, 33, 1)).ReadSettings();
    Check(s.Where(x => x.Name.Length == 0).All(x => x.Dupes.Length == 0));
});
Test("Filtrado estricto: GUID, nombre y tipo de VarStore", () =>
{
    var c = Fixture.Catalog(Fixture.Numeric(100, 8, 32, 1, varId: 2), Fixture.Numeric(101, 8, 33, 1, varId: 3));
    Equal(6, c.ReadSettings(dump).Count);
    var context = new EvaluationContext(c.FormSets.Single(), dump);
    Equal((ulong?)null, context.ReadQuestion(100)); Equal((ulong?)null, context.ReadQuestion(101));
});
Test("Dump truncado y offset fuera del VarStore", () =>
{
    var c = Fixture.Catalog(Fixture.Numeric(100, 8, 63, 2));
    var context = new EvaluationContext(c.FormSets.Single(), dump);
    Equal((ulong?)null, context.ReadQuestion(100));
    Equal((ulong?)null, new EvaluationContext(c.FormSets.Single(), new byte[1]).ReadQuestion(3));
});
Test("QID ambiguo no se evalúa", () =>
{
    var c = Fixture.Catalog(Fixture.Numeric(1, 8, 32, 1));
    Equal((ulong?)null, new EvaluationContext(c.FormSets.Single(), dump).ReadQuestion(1));
});
Test("Valor calculado no se confunde con bytes almacenados", () =>
{
    var c = Fixture.Catalog(Fixture.Numeric(100, 8, 32, 1, Fixture.Scope(0x5a, [], Fixture.Op(0x46))));
    Equal((ulong?)null, new EvaluationContext(c.FormSets.Single(), dump).ReadQuestion(100));
    Check(c.ReadSettings(dump).Single(x => x.QuestionId == 100).CurrentIssue is not null);
});
Test("Condición de opción no oculta toda la pregunta", () =>
{
    var c = Fixture.Catalog(Fixture.OneOf(100, 8, 32, Fixture.Scope(0x0a, [], Fixture.Op(0x46), Fixture.Op(9, Fixture.U16(6), [0, 0, 1]))));
    var s = c.ReadSettings().Single(x => x.QuestionId == 100);
    Equal("si", s.Visible); Equal("suppressif", s.Options.Single().Conditions.Single().Kind);
});
Test("IFR rechaza longitud cero, paquetes truncados y ámbitos sin END", () =>
{
    Reject(() => IfrParser.ParsePackage(Fixture.Package(2, [14, 0]), Fixture.Texts));
    var p = Fixture.FormsPackage();
    Reject(() => IfrParser.ParsePackage(p.AsSpan(0, p.Length - 1), Fixture.Texts));
    p[^1] = 0;
    Reject(() => IfrParser.ParsePackage(p, Fixture.Texts));
});
Test("Textos HII: UCS2, duplicados, saltos, fuentes y extensión", () =>
{
    var p = Fixture.StringPackage(Fixture.Join([0x14], Encoding.Unicode.GetBytes("Uno\0"), [0x20, 1, 0, 0x22, 2, 0x21, 1, 0,
        0x30, 0x80, 3, 0x15, 1], Encoding.Unicode.GetBytes("Seis\0"), [0]));
    var t = HiiStrings.Parse(p);
    Equal("en-US", t.Language); Equal("Uno", t.Strings[1]); Equal("Uno", t.Strings[2]); Equal("Seis", t.Strings[6]);
    Equal(3, t.Strings.Count);
});
Test("Textos HII: múltiples UCS2 y ASCII", () =>
{
    var t = HiiStrings.Parse(Fixture.StringPackage(Fixture.Join([0x16, 2, 0], Encoding.Unicode.GetBytes("A\0B\0"), [0x10], Encoding.ASCII.GetBytes("C\0"), [0])));
    Equal("A", t.Strings[1]); Equal("B", t.Strings[2]); Equal("C", t.Strings[3]);
});
Test("Textos HII no desplazan IDs ante bloques desconocidos", () =>
{
    Reject(() => HiiStrings.Parse(Fixture.StringPackage([0x99, 0])));
    Reject(() => HiiStrings.Parse(Fixture.StringPackage([0x14, 65, 0])));
    Reject(() => HiiStrings.Parse(Fixture.StringPackage([0x20, 1, 0, 0])));
});

byte[] knownVector = Convert.FromHexString("5d00008000ffffffffffffffff00241bc98621248f18a5f827ef1c89b15c161e55bdd19d0bffff88280000");
Test("LZMA alone: vector conocido con fin de flujo", () =>
{
    Equal(string.Concat(Enumerable.Repeat("Hola BIOS!\n", 100)), Encoding.ASCII.GetString(LzmaAlone.Decode(knownVector)));
});
Test("LZMA alone: longitud conocida y límite exacto", () =>
{
    byte[] vector = (byte[])knownVector.Clone();
    BinaryPrimitives.WriteUInt64LittleEndian(vector.AsSpan(5), 1100);
    Equal(1100, LzmaAlone.Decode(vector, 1100).Length);
    Reject(() => LzmaAlone.Decode(vector, 1099));
});
Test("LZMA alone: truncado, propiedades, límite y fin prematuro", () =>
{
    Reject(() => LzmaAlone.Decode(knownVector.AsSpan(0, 20)));
    Reject(() => LzmaAlone.Decode(knownVector, 100));
    byte[] vector = (byte[])knownVector.Clone(); vector[0] = 225;
    Reject(() => LzmaAlone.Decode(vector));
    vector = (byte[])knownVector.Clone(); BinaryPrimitives.WriteUInt64LittleEndian(vector.AsSpan(5), 1101);
    Reject(() => LzmaAlone.Decode(vector));
    vector = (byte[])knownVector.Clone(); vector[13] = 1;
    Reject(() => LzmaAlone.Decode(vector));
});
Test("LZMA: tres propiedades, diccionario pequeño y patrones mixtos", () =>
{
    byte[] ascending = Enumerable.Range(0, 256).Select(i => (byte)i).ToArray();
    byte[] descending = ascending.Reverse().ToArray();
    var expected = Fixture.Join(Enumerable.Repeat(ascending, 4).ToArray())
        .Concat(Enumerable.Repeat((byte)'A', 2000)).Concat(Fixture.Join(Enumerable.Repeat(descending, 4).ToArray()))
        .Concat(Fixture.Join(Enumerable.Repeat(ascending, 600).ToArray())).ToArray();
    foreach (string name in new[] { "mixto-3-0-2.hex", "mixto-0-0-0.hex", "mixto-2-2-4.hex" })
    {
        byte[] vector = Convert.FromHexString(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "vectors", name)).Trim());
        Check(expected.SequenceEqual(LzmaAlone.Decode(vector)), name);
    }
});
Test("Firmware: paquetes cercanos y SHA-256 de imagen", () =>
{
    byte[] data = Fixture.Join(new byte[32], Fixture.FormsPackage(), Fixture.StringsFromDictionary(), new byte[32]);
    var c = FirmwareReader.Read(data);
    Equal(1, c.FormSets.Count); Equal(1, c.StringPackages);
    Equal("Toggle", c.ReadSettings(dump)[0].Name);
    Equal(64, c.ImageSha256!.Length);
});
Test("Firmware: un paquete vecino incompleto no roba los textos del formulario", () =>
{
    byte[] data = Fixture.Join(Fixture.StringsFromDictionary(), new byte[20], Fixture.FormsPackage(), Fixture.StringPackage([0x14, 88, 0, 0, 0, 0]));
    var c = FirmwareReader.Read(data);
    Equal(2, c.StringPackages); Equal("Toggle", c.ReadSettings(dump)[0].Name);
    Equal("Synthetic setup", c.FormSets.Single().Name);
});
Test("Firmware: descompresión GUID anidada de dos niveles", () =>
{
    byte[] compressed = Convert.FromHexString(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "vectors", "anidado.hex")).Trim());
    byte[] image = Fixture.Guided(compressed);
    var c = FirmwareReader.Read(image);
    Equal(2, c.LzmaSections); Equal(2, c.MaximumCompressionDepth);
    Equal(24L + knownVector.Length + 1100, c.DecompressedBytes);
    Equal(1100, c.CompressionSections[1].Length);
    Equal(Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(Encoding.ASCII.GetBytes(string.Concat(Enumerable.Repeat("Hola BIOS!\n", 100))))), c.CompressionSections[1].Sha256);
});
Test("Menús: solo se confirma lo que cuelga de los menús que enseña la placa", () =>
{
    byte[] Form(ushort id, params byte[][] children) => Fixture.Scope(1, Fixture.Join(Fixture.U16(id), Fixture.U16(2)), children);
    byte[] Ref(ushort qid, ushort to) => Fixture.Op(0x0f, Fixture.U16(8), Fixture.U16(4), Fixture.U16(qid), Fixture.U16(0), Fixture.U16(0), [0], Fixture.U16(to));
    var package = Fixture.Package(2, Fixture.Scope(0x0e, Fixture.Join(new Guid("12345678-1234-5678-9000-123456789abc").ToByteArray(), Fixture.U16(1), Fixture.U16(4), [0]),
        Fixture.Store(1, "Setup", SetupIdentity.Guid),
        Form(10, Fixture.OneOf(1, 3, 0, Fixture.Op(9, Fixture.U16(5), [0, 0, 0]), Fixture.Op(9, Fixture.U16(6), [0x10, 0, 1])),
            Ref(50, 20), Ref(51, 30), Fixture.Scope(0x0a, [], Fixture.Op(0x46), Ref(52, 40)),
            Fixture.Scope(0x0a, [], Fixture.Op(0x12, Fixture.U16(1), Fixture.U16(1)), Ref(53, 50))),
        Form(90, Ref(54, 60)),
        Form(20, Fixture.Numeric(100, 9, 32, 1)), Form(30, Ref(55, 31)), Form(31, Fixture.Numeric(101, 9, 33, 1)),
        Form(40, Fixture.Numeric(102, 9, 34, 1)), Form(50, Fixture.Numeric(103, 9, 35, 1)), Form(60, Fixture.Numeric(104, 9, 36, 1))));
    var c = new Catalog { ImageSha256 = new string('0', 64) }; c.FormSets.AddRange(IfrParser.ParsePackage(package, Fixture.Texts));
    var f = c.FormSets.Single(); Equal(6, f.Links.Count);
    string V(Catalog k, byte[]? d, ushort q) => k.ReadSettings(d).Single(x => x.QuestionId == q).Visible;
    Equal("si", V(c, dump, 104));                     // sin menús conocidos no se filtra
    f.MenuRoots.Add(10);
    Equal("si", V(c, dump, 100)); Equal("si", V(c, dump, 101));   // directo y a dos niveles
    Equal("no", V(c, dump, 102));                     // enlace con suppressif verdadero
    Equal("no", c.ReadSettings(dump).Single(x => x.QuestionId == 102).Selectable);
    Equal("no", V(c, dump, 103));                     // dump[0] = 1: EqIdVal verdadero oculta el enlace
    Equal("desconocido", V(c, null, 103));            // sin datos: sin confirmar
    Equal("desconocido", V(c, dump, 104));            // solo se llega desde un menú que la placa no enseña
    var json = System.Text.Json.JsonSerializer.Serialize(EmbeddedCatalog.From(c, "X", "1", 64), EmbeddedCatalog.Json);
    var back = System.Text.Json.JsonSerializer.Deserialize<EmbeddedCatalog>(json, EmbeddedCatalog.Json)!.ToCatalog();
    Equal("si", V(back, dump, 101)); Equal("desconocido", V(back, dump, 104)); Equal("no", V(back, dump, 103));
});

int failed = 0;
foreach (var (name, run) in tests)
{
    try { run(); Console.WriteLine($"OK: {name}"); }
    catch (Exception e) { failed++; Console.Error.WriteLine($"FALLO: {name}: {e.Message}"); }
}
Console.WriteLine($"Pruebas: {tests.Count}; correctas: {tests.Count - failed}; fallidas: {failed}.");
return failed == 0 ? 0 : 1;

internal static class Fixture
{
    public static readonly IReadOnlyDictionary<int, string> Texts = new Dictionary<int, string>
    {
        [1] = "Synthetic setup", [2] = "Synthetic form", [3] = "Toggle", [4] = "Synthetic help",
        [5] = "Disabled", [6] = "Enabled", [7] = "Repeat", [8] = "Conditional", [9] = "Numeric", [10] = "Checkbox"
    };
    public static byte[] Join(params byte[][] pieces) => pieces.SelectMany(p => p).ToArray();
    public static byte[] U16(ushort value) => [(byte)value, (byte)(value >> 8)];
    public static byte[] Number(ulong value, int size) => Enumerable.Range(0, size).Select(i => (byte)(value >> (8 * i))).ToArray();
    public static byte[] Op(byte code, params byte[][] payload)
    {
        byte[] bytes = Join(payload);
        return Join([code, checked((byte)(bytes.Length + 2))], bytes);
    }
    public static byte[] Scope(byte code, byte[] payload, params byte[][] children)
    {
        byte[] head = Op(code, payload); head[1] |= 0x80;
        return Join(head, Join(children), [0x29, 2]);
    }
    public static byte[] Expression(params byte[][] tokens)
    {
        if (tokens.Length == 1) return tokens[0];
        var first = (byte[])tokens[0].Clone(); first[1] |= 0x80;
        return Join(first, Join(tokens.Skip(1).ToArray()), [0x29, 2]);
    }
    private static byte[] Header(ushort id, ushort name, ushort offset, ushort varId = 1) => Join(U16(name), U16(4), U16(id), U16(varId), U16(offset), [0]);
    public static byte[] Numeric(ushort id, ushort name, ushort offset, int size, byte[]? child = null, ushort varId = 1)
    {
        byte type = size == 1 ? (byte)0 : size == 2 ? (byte)1 : size == 4 ? (byte)2 : (byte)3;
        return Scope(7, Join(Header(id, name, offset, varId), [type], Number(0, size), Number(ulong.MaxValue, size), Number(1, size)), child ?? []);
    }
    public static byte[] OneOf(ushort id, ushort name, ushort offset, params byte[][] options) =>
        Scope(5, Join(Header(id, name, offset), [0, 0, 1, 1]), options);
    public static byte[] Store(ushort id, string name, Guid guid) => Op(0x24, guid.ToByteArray(), U16(id), U16(64), Encoding.ASCII.GetBytes(name + "\0"));
    public static byte[] FormsPackage(params byte[][] extra)
    {
        byte[][] initial = [
            OneOf(1, 3, 0, Op(9, U16(5), [0, 0, 0]), Op(9, U16(6), [0x10, 0, 1])),
            Numeric(2, 9, 1, 1), Numeric(3, 9, 2, 2), Numeric(4, 9, 4, 4), Numeric(5, 9, 8, 8),
            Scope(6, Join(Header(6, 10, 16), [1]))
        ];
        return Package(2, Scope(0x0e, Join(new Guid("12345678-1234-5678-9000-123456789abc").ToByteArray(), U16(1), U16(4), [0]),
            Store(1, "Setup", SetupIdentity.Guid), Store(2, "Setup", Guid.Empty), Store(3, "Other", SetupIdentity.Guid),
            Scope(1, Join(U16(1), U16(2)), Join(initial), Join(extra))));
    }
    public static Catalog Catalog(params byte[][] extra)
    {
        var result = new Catalog(); result.FormSets.AddRange(IfrParser.ParsePackage(FormsPackage(extra), Texts)); return result;
    }
    public static byte[] Package(byte type, byte[] data)
    {
        int length = data.Length + 4;
        return Join([(byte)length, (byte)(length >> 8), (byte)(length >> 16), type], data);
    }
    public static byte[] StringPackage(byte[] blocks)
    {
        byte[] header = new byte[48];
        BinaryPrimitives.WriteUInt32LittleEndian(header, 52);
        BinaryPrimitives.WriteUInt32LittleEndian(header.AsSpan(4), 52);
        Encoding.ASCII.GetBytes("en-US\0").CopyTo(header, 42);
        return Package(4, Join(header, blocks));
    }
    public static byte[] StringsFromDictionary() => StringPackage(Join(Texts.OrderBy(p => p.Key)
        .Select(p => Join([0x14], Encoding.Unicode.GetBytes(p.Value + "\0"))).Append(new byte[] { 0 }).ToArray()));
    public static byte[] Guided(byte[] compressed) => Package(2, Join(new Guid("EE4E5898-3914-4259-9D6E-DC7BD79403CF").ToByteArray(), U16(24), U16(1), compressed));
}
