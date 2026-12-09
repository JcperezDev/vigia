namespace BiosIfr;

public static class IfrParser
{
    /// <summary>Recibe el paquete HII tipo 2 completo, incluida su cabecera de cuatro bytes.</summary>
    public static List<FormSet> ParsePackage(ReadOnlySpan<byte> package, IReadOnlyDictionary<int, string> strings,
        string source = "sintético", int packageOffset = 0, int? stringPackageOffset = null)
    {
        BinaryData.Require(package, 0, 4);
        if (package[3] != 2 || BinaryData.U24(package, 0) != package.Length)
            throw new InvalidDataException("Paquete HII de formularios inválido.");
        var (roots, _) = IfrTree.Parse(package[4..]);
        List<FormSet> result = [];
        string Text(ushort id) => id == 0 ? "" : strings.TryGetValue(id, out string? text) ? text : $"[texto HII #{id}]";
        foreach (var root in roots)
        {
            if (root.Code != 0x0e) throw new InvalidDataException("Raíz del paquete sin FORM_SET.");
            BinaryData.Require(root.Data, 0, 23);
            int classCount = root.Data[22] & 3;
            if (root.Data.Length != 23 + classCount * 16 || (root.Data[1] & 0x80) == 0)
                throw new InvalidDataException("FORM_SET inválido.");
            var formSet = new FormSet
            {
                Guid = new Guid(root.Data.AsSpan(2, 16)), Name = Text(BinaryData.U16(root.Data, 18)), Source = source,
                PackageOffset = packageOffset, StringPackageOffset = stringPackageOffset,
                OperationCount = IfrTree.Descendants([root]).Sum(n => 1 + ((n.Data[1] & 0x80) != 0 ? 1 : 0))
            };
            foreach (var store in IfrTree.Descendants(root.Children).Where(n => n.Code is 0x24 or 0x25 or 0x26))
                formSet.VarStores.Add(ParseStore(store));

            void Visit(IEnumerable<IfrNode> nodes, FormInfo? form, List<Condition> conditions, Question? owner)
            {
                foreach (var node in nodes)
                {
                    var b = node.Data;
                    ushort U(int p) => BinaryData.U16(b, p);
                    if (node.Code is 0x0a or 0x19 or 0x1e)
                    {
                        var condition = new Condition(node.Code == 0x0a ? "suppressif" : node.Code == 0x19 ? "grayoutif" : "disableif",
                            node.Children.Count > 0 ? Expressions.Parse(node.Children[0]) : new Expression("Unknown", Raw: Convert.ToHexString(b)));
                        Visit(node.Children.Skip(1), form, [.. conditions, condition], owner);
                        continue;
                    }
                    if (node.Code == 0x01)
                    {
                        form = new FormInfo(U(2), Text(U(4)));
                        formSet.Forms.Add(form);
                        Visit(node.Children, form, conditions, null);
                        continue;
                    }
                    // REF (goto a otro menú). Solo cuenta dentro del mismo formset: REF3/REF4 con otro GUID no se siguen.
                    if (node.Code == 0x0f && form is not null && b.Length >= 15)
                    {
                        bool other = b.Length >= 33 && new Guid(b.AsSpan(17, 16)) is var g && g != Guid.Empty && g != formSet.Guid;
                        ushort to = U(13);
                        if (!other && to != 0 && to != form.Id) formSet.Links.Add(new FormLink(form.Id, to, Text(U(2)), conditions.ToArray()));
                        Visit(node.Children, form, conditions, owner);
                        continue;
                    }
                    if (node.Code is 0x05 or 0x06 or 0x07)
                    {
                        BinaryData.Require(b, 0, 14);
                        int size = node.Code == 0x06 ? 1 : 1 << (b[13] & 3);
                        ulong? minimum = null, maximum = null, step = null;
                        if (node.Code != 0x06)
                        {
                            minimum = BinaryData.Unsigned(b, 14, size);
                            maximum = BinaryData.Unsigned(b, 14 + size, size);
                            step = BinaryData.Unsigned(b, 14 + 2 * size, size);
                        }
                        var question = new Question
                        {
                            Name = Text(U(2)), Help = Text(U(4)), Id = U(6), VarStoreId = U(8), Offset = U(10), Flags = b[12],
                            Form = form?.Name ?? "", FormId = form?.Id ?? 0, Size = size,
                            Kind = node.Code == 5 ? "OneOf" : node.Code == 6 ? "CheckBox" : "Numeric",
                            Minimum = minimum, Maximum = maximum, Step = step, Conditions = conditions.ToArray()
                        };
                        if (node.Code == 0x06)
                        {
                            if ((b[13] & 1) != 0) question.Defaults.Add(new(0, 1, "bandera CheckBox"));
                            if ((b[13] & 2) != 0) question.Defaults.Add(new(1, 1, "bandera CheckBox"));
                        }
                        formSet.Questions.Add(question);
                        Visit(node.Children, form, conditions, question);
                        continue;
                    }
                    if (owner is not null && node.Code == 0x09)
                    {
                        BinaryData.Require(b, 0, 6);
                        int size = BinaryData.NumericSize(b[5]);
                        ulong? value = size == 0 ? null : BinaryData.Unsigned(b, 6, size);
                        owner.Options.Add(new(Text(U(2)), value, b[5], b[4], conditions.ToArray()));
                        if ((b[4] & 0x10) != 0) owner.Defaults.Add(new(0, value, "opción OneOf"));
                        if ((b[4] & 0x20) != 0) owner.Defaults.Add(new(1, value, "opción OneOf"));
                        // Una opción tiene su propio ámbito; sus hijos no son preguntas del propietario.
                        continue;
                    }
                    if (owner is not null && node.Code == 0x5b)
                    {
                        BinaryData.Require(b, 0, 5);
                        int size = BinaryData.NumericSize(b[4]);
                        ulong? value = size == 0 ? null : BinaryData.Unsigned(b, 5, size);
                        owner.Defaults.Add(new(U(2), value, "DEFAULT", node.Children.Count == 0 ? null : Expressions.Parse(node.Children[0])));
                        continue;
                    }
                    if (owner is not null && node.Code is 0x2d or 0x5a) owner.ComputedValue = true;
                    // No ejecutar validaciones, callbacks, READ/WRITE, reglas ni extensiones GUID.
                    if (node.Code is 0x10 or 0x11 or 0x18 or 0x2d or 0x2e or 0x5a or 0x5f or 0x63) continue;
                    Visit(node.Children, form, conditions, owner);
                }
            }
            Visit(root.Children, null, [], null);
            result.Add(formSet);
        }
        return result;
    }

    private static VarStore ParseStore(IfrNode node)
    {
        var b = node.Data;
        switch (node.Code)
        {
            case 0x24:
                BinaryData.Require(b, 0, 23);
                return new(BinaryData.U16(b, 18), BinaryData.AsciiZ(b, 22), new Guid(b.AsSpan(2, 16)), BinaryData.U16(b, 20), "buffer");
            case 0x25:
                BinaryData.Require(b, 0, 20);
                return new(BinaryData.U16(b, 2), "", new Guid(b.AsSpan(4, 16)), 0, "name/value");
            case 0x26:
                BinaryData.Require(b, 0, 27);
                return new(BinaryData.U16(b, 2), BinaryData.AsciiZ(b, 26), new Guid(b.AsSpan(4, 16)), BinaryData.U16(b, 24), "efi");
            default: throw new InvalidDataException("VarStore no admitido.");
        }
    }
}
