using System.Text.Json.Serialization;

namespace BiosIfr;

public static class SetupIdentity
{
    public static readonly Guid Guid = new("EC87D643-EBA4-4BB5-A1E5-3F3E36B20DA9");
    public static bool Matches(VarStore store) => store.Name == "Setup" && store.Guid == Guid && store.Kind == "buffer";
}

public sealed record VarStore(ushort Id, string Name, Guid Guid, int Size, string Kind);
public sealed record FormInfo(ushort Id, string Name);
/// <summary>Enlace de menú (REF): desde qué formulario se entra a otro y bajo qué condiciones se ve.</summary>
public sealed record FormLink(ushort From, ushort To, string Name, Condition[] Conditions);
public sealed record Expression(string Op, ulong? Value = null, ushort? QuestionId = null,
    ushort? VarStoreId = null, int? Offset = null, int? Size = null,
    ulong[]? Values = null, Expression[]? Args = null, string? Raw = null, byte? Type = null);
public sealed record Condition(string Kind, Expression Expression);
public sealed record DefaultValue(ushort Id, ulong? Value, string Source, Expression? Expression = null);
public sealed record QuestionOption(string Text, ulong? Value, byte Type, byte Flags, Condition[] Conditions);

public sealed class Question
{
    public required string Name { get; init; }
    public required string Help { get; init; }
    public required string Form { get; init; }
    public ushort FormId { get; init; }
    public ushort Id { get; init; }
    public ushort VarStoreId { get; init; }
    public int Offset { get; init; }
    public int Size { get; init; }
    public required string Kind { get; init; }
    public byte Flags { get; init; }
    public ulong? Minimum { get; init; }
    public ulong? Maximum { get; init; }
    public ulong? Step { get; init; }
    public bool ComputedValue { get; set; }
    public List<QuestionOption> Options { get; } = [];
    public List<DefaultValue> Defaults { get; } = [];
    public required Condition[] Conditions { get; init; }
}

public sealed class FormSet
{
    public required Guid Guid { get; init; }
    public required string Name { get; init; }
    public required string Source { get; init; }
    public int PackageOffset { get; init; }
    public int? StringPackageOffset { get; init; }
    public int OperationCount { get; init; }
    public List<VarStore> VarStores { get; } = [];
    public List<FormInfo> Forms { get; } = [];
    public List<FormLink> Links { get; } = [];
    /// <summary>Menús de arriba que enseña la pantalla de la placa (p. ej. en MSI: Settings, Overclocking…). Vacío = no se filtra por menú.</summary>
    public List<ushort> MenuRoots { get; } = [];
    [JsonIgnore] public List<Question> Questions { get; } = [];
    public int QuestionCount => Questions.Count;
}

public sealed record DuplicateLocation(Guid FormSet, string Form, ushort QuestionId, int Offset);
public sealed record CompressionSection(string Source, int Length, string Sha256);
public sealed record Setting(string Name, string Help, string Form, int Offset, int Size,
    QuestionOption[] Options, string Visible, string Selectable, DuplicateLocation[] Dupes,
    Guid FormSet, ushort FormId, ushort QuestionId, ushort VarStoreId, string Kind,
    DefaultValue[] Defaults, Condition[] Conditions, ulong? Minimum, ulong? Maximum, ulong? Step)
{
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public ulong? Current { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? CurrentText { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] public string? CurrentIssue { get; init; }
}

public sealed class Catalog
{
    public string? ImageSha256 { get; set; }
    public int LzmaSections { get; set; }
    public int MaximumCompressionDepth { get; set; }
    public long DecompressedBytes { get; set; }
    public int StringPackages { get; set; }
    public List<CompressionSection> CompressionSections { get; } = [];
    public List<string> Warnings { get; } = [];
    public List<FormSet> FormSets { get; } = [];

    public List<Setting> ReadSettings(byte[]? setup = null, IReadOnlyDictionary<string, byte[]>? others = null)
    {
        var selected = FormSets.SelectMany(f => f.Questions.Where(q =>
            f.VarStores.Any(v => v.Id == q.VarStoreId && SetupIdentity.Matches(v))).Select(q => (f, q))).ToList();
        var result = new List<Setting>();
        var names = selected.GroupBy(x => x.q.Name, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.ToList(), StringComparer.OrdinalIgnoreCase);
        var contexts = selected.Select(x => x.f).Distinct().ToDictionary(f => f, f => new EvaluationContext(f, setup, others));
        var reach = contexts.ToDictionary(c => c.Key, c => Reach(c.Key, c.Value));
        bool menus = FormSets.Any(f => f.MenuRoots.Count > 0);   // si se conocen los menús, otros formsets quedan sin confirmar
        foreach (var (f, q) in selected)
        {
            var context = contexts[f];
            bool hidden = false, inactive = (q.Flags & 1) != 0, unknown = false;
            foreach (var condition in q.Conditions)
            {
                bool? state = context.EvaluateBoolean(condition.Expression);
                if (state is null) unknown = true;
                if (state == true)
                {
                    inactive = true;
                    if (condition.Kind != "grayoutif") hidden = true;
                }
            }
            // el menú del ajuste también tiene que verse: si no se llega desde los menús de la placa, no está confirmado
            int form = reach[f] is { } r ? r.GetValueOrDefault(q.FormId, 1) : menus ? 1 : 2;
            ulong? current = context.ReadQuestion(q.Id);
            var duplicates = string.IsNullOrWhiteSpace(q.Name) ? [] : names[q.Name].Where(x => x.q.Offset != q.Offset)
                .Select(x => new DuplicateLocation(x.f.Guid, x.q.Form, x.q.Id, x.q.Offset)).Distinct().ToArray();
            result.Add(new Setting(q.Name, q.Help, q.Form, q.Offset, q.Size, q.Options.ToArray(),
                Min(unknown ? "desconocido" : hidden ? "no" : "si", form),
                Min(hidden || inactive ? "no" : unknown ? "desconocido" : "si", form), duplicates,
                f.Guid, q.FormId, q.Id, q.VarStoreId, q.Kind, q.Defaults.ToArray(), q.Conditions,
                q.Minimum, q.Maximum, q.Step)
            {
                Current = current,
                CurrentText = current is null ? null : q.Options.FirstOrDefault(o => o.Value == current)?.Text,
                CurrentIssue = setup is not null && current is null ? "No se puede obtener del dump: límites, referencia ambigua o valor calculado." : null
            });
        }
        return result;
    }

    static string Min(string state, int form) => form == 0 ? "no" : form == 1 && state == "si" ? "desconocido" : state;

    /// <summary>
    /// Qué formularios se pueden abrir desde los menús de la placa: 2 = sí, 1 = sin confirmar, 0 = oculto.
    /// Un enlace con suppressif/grayoutif/disableif verdadero no deja entrar; con condición sin valor queda sin confirmar.
    /// Los formularios a los que no se llega desde esos menús no aparecen (sin confirmar). null = sin menús conocidos.
    /// </summary>
    public static Dictionary<ushort, int>? Reach(FormSet formSet, EvaluationContext context)
    {
        if (formSet.MenuRoots.Count == 0) return null;
        var state = new Dictionary<ushort, int>();
        var outgoing = formSet.Links.ToLookup(l => l.From);
        var queue = new Queue<ushort>();
        foreach (var root in formSet.MenuRoots) { state[root] = 2; queue.Enqueue(root); }
        while (queue.Count > 0)
        {
            var from = queue.Dequeue();
            foreach (var link in outgoing[from])
            {
                int open = 2;
                foreach (var condition in link.Conditions)
                {
                    bool? on = context.EvaluateBoolean(condition.Expression);
                    if (on == true) open = 0; else if (on is null && open > 0) open = 1;
                }
                int next = Math.Min(state[from], open);
                if (state.TryGetValue(link.To, out int old) && old >= next) continue;
                state[link.To] = next; queue.Enqueue(link.To);
            }
        }
        return state;
    }
}
