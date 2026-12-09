using System.Text.Json;
using System.Text.Json.Serialization;

namespace BiosIfr;

// Se genera offline; conserva también las preguntas de otras variables para evaluar referencias.
public sealed record EmbeddedForm(Guid Guid, string Name, string Source, VarStore[] VarStores, FormInfo[] Forms, Question[] Questions,
    FormLink[]? Links = null, ushort[]? MenuRoots = null);
public sealed record EmbeddedCatalog(string Board, string Version, string ImageSha256, int SetupSize,
    EmbeddedForm[] FormSets, Setting[] Settings)
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        PreferredObjectCreationHandling = JsonObjectCreationHandling.Populate
    };

    public static EmbeddedCatalog From(Catalog catalog, string board, string version, int size) => new(
        board, version, catalog.ImageSha256!, size,
        catalog.FormSets.Where(f => f.VarStores.Any(SetupIdentity.Matches)).Select(f => new EmbeddedForm(f.Guid, f.Name, f.Source,
            f.VarStores.ToArray(), f.Forms.ToArray(), f.Questions.ToArray(), f.Links.ToArray(), f.MenuRoots.ToArray())).ToArray(), catalog.ReadSettings().ToArray());

    public Catalog ToCatalog()
    {
        var result = new Catalog { ImageSha256 = ImageSha256 };
        foreach (var f in FormSets)
        {
            var form = new FormSet { Guid = f.Guid, Name = f.Name, Source = f.Source };
            form.VarStores.AddRange(f.VarStores); form.Forms.AddRange(f.Forms); form.Questions.AddRange(f.Questions);
            form.Links.AddRange(f.Links ?? []); form.MenuRoots.AddRange(f.MenuRoots ?? []);
            result.FormSets.Add(form);
        }
        return result;
    }
}
