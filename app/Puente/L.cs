using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Puente;

/// <summary>
/// Textos de Puente en el idioma que eligió el usuario en Vigia (settings.json → "lang"; "auto" = el de Windows).
/// Los textos se escriben en español en el código y aquí se traducen al mostrarlos. {0} = parte variable (una versión, un número).
/// Si un texto no está, se ve en español.
/// </summary>
static class L
{
    static string? _lang;
    public static string Lang => _lang ??= Pick();

    static string Pick()
    {
        string? pref = Environment.GetEnvironmentVariable("VIGIA_LANG");   // para probar --render en otro idioma
        try
        {
            var f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Vigia", "settings.json");
            if (pref is null && File.Exists(f) && JsonDocument.Parse(File.ReadAllText(f)).RootElement.TryGetProperty("lang", out var l)) pref = l.GetString();
        }
        catch { /* sin ajustes: idioma de Windows */ }
        if (pref is { Length: > 0 } && pref != "auto") return Dicts.ContainsKey(pref) || pref == "es" ? pref : "es";
        var sys = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        return sys == "es" || Dicts.ContainsKey(sys) ? sys : "en";
    }

    /// <summary>Traduce un texto ya armado. Prueba entero, luego como plantilla con {0}, luego frase por frase.</summary>
    public static string T(string s)
    {
        if (Lang == "es" || string.IsNullOrEmpty(s) || !Dicts.TryGetValue(Lang, out var d)) return s;
        if (Find(d, s) is { } hit) return hit;
        var bits = Frases(s);
        if (bits.Length > 1) return string.Join(" ", bits.Select(T));
        return s;
    }

    /// <summary>El texto tal cual o como plantilla con {0}; null si ese idioma no lo tiene.</summary>
    static string? Find(Dictionary<string, string> d, string s) => Lookup(d, s) ?? Flip(d, s);

    /// <summary>La misma frase con la primera letra al revés. En el código los textos se arman en minúscula («no pude
    /// leer…») y se capitalizan al mostrarlos, así que la misma frase llega aquí de las dos formas; la traducción
    /// vuelve con la capitalización del original.</summary>
    static string? Flip(Dictionary<string, string> d, string s)
    {
        if (s.Length == 0 || !char.IsLetter(s[0])) return null;
        var otra = (char.IsUpper(s[0]) ? char.ToLowerInvariant(s[0]) : char.ToUpperInvariant(s[0])) + s[1..];
        if (Lookup(d, otra) is not { Length: > 0 } t) return null;
        return (char.IsUpper(s[0]) ? char.ToUpperInvariant(t[0]) : char.ToLowerInvariant(t[0])) + t[1..];
    }

    static string? Lookup(Dictionary<string, string> d, string s)
    {
        if (d.TryGetValue(s, out var t)) return t;
        foreach (var (k, v) in d)
        {
            if (!k.Contains("{0}")) continue;
            var parts = k.Split("{0}");
            var m = Regex.Match(s, "^" + string.Join("(.+?)", parts.Select(Regex.Escape)) + "$", RegexOptions.Singleline);
            if (m.Success) return v.Replace("{0}", m.Groups[1].Value);
        }
        return null;
    }

    static string[] Frases(string s) => Regex.Split(s, @"(?<=[.!?]) (?=[A-ZÁÉÍÓÚ¿])");

    /// <summary>Para las pruebas: qué frases de este texto se quedarían en español en cada idioma (debería ser ninguna).</summary>
    internal static List<string> SinTraducir(string s)
    {
        var faltan = new List<string>();
        foreach (var (lang, d) in Dicts)
        {
            if (Find(d, s) is not null) continue;
            foreach (var bit in Frases(s))
                if (Find(d, bit) is null) faltan.Add(lang + ": " + bit);
        }
        return faltan;
    }

    static Dictionary<string, string> D(params string[] kv)
    {
        var d = new Dictionary<string, string>();
        for (int i = 0; i + 1 < kv.Length; i += 2) d[Es[i / 2]] = kv[i + 1] ?? kv[i];
        return d;
    }

    // el orden de esta lista es el de cada idioma de abajo
    static readonly string[] Es =
    [
        "Buscando actualizaciones…", "Mirando la última versión publicada.", "Descargando Vigia {0}", "Listo: Vigia {0}",
        "La {0} quedó guardada por si quieres volver a ella.", "Vigia está al día", "Tienes la versión {0}, que es la última.",
        "Abrir Vigia", "Cerrar", "No se pudo terminar", "Vigia sigue como estaba.", "Instalando Vigia {0}", "Actualizando a Vigia {0}",
        "Preparando la descarga.", "Tienes la {0}.", "Comprobando Vigia {0}", "Revisando la firma: solo se instala lo que publicó Vigia.",
        "La firma no coincide.", "El archivo no viene de la publicación de Vigia; no se instaló nada.", "Preparando Vigia {0}",
        "Descomprimiendo.", "No apagues el PC; tarda unos segundos.", "Tienes accesos en el Escritorio y en Inicio.",
        "No hay versión anterior", "El instalador guarda la versión anterior cuando actualiza Vigia.", "Todavía no hay ninguna.",
        "¿Volver a Vigia {0}?", "Volver", "Volviendo a Vigia {0}", "Cerrando Vigia.", "La {0} quedó guardada como anterior.",
        "¿Quitar Vigia de este PC?", "Quitar", "Quitando Vigia", "Listo: Vigia quitada", "Queda solo el instalador; Windows lo borra en el próximo reinicio.", "No quedó nada en Archivos de programa.",
        "Esperando a que se cierre Vigia", "Cerrando Vigia", "Cancelar", "Todavía no hay ninguna versión publicada.",
        "Este instalador se compiló sin clave pública.", "Quedará guardada y podrás volver a ella.", "Ahora tienes la {0}.",
        "Tus ajustes y las copias de lo que cambió Vigia se quedan en {0}.",
        "Se cortó la conexión", "Reintentando en unos segundos.", "Se cortó la conexión con GitHub.", "Revisa tu internet y dale a Reintentar: la descarga sigue donde se quedó.", "Reintentar", "Algo falló en este PC.", "Los detalles quedaron en {0}.",
        "Ya hay una carpeta {0} que no es de Vigia.", "No se toca: muévela o bórrala tú y vuelve a intentarlo.", "Quedan archivos de la Vigia que quitaste antes y siguen en uso.", "Reinicia el PC y vuelve a intentarlo.",
        "Copiar detalles", "Los detalles están copiados: pégalos en un mensaje.", "No se pudieron copiar los detalles.",
        "Tu antivirus quitó o bloqueó {0} al descomprimir Vigia.", "El paquete llegó entero y con la firma de Vigia.", "Abre tu antivirus, restaura lo que puso en cuarentena o añade una excepción para la carpeta Vigia de Archivos de programa, y vuelve a intentarlo.",
        "Tu antivirus quitó {0} de Vigia justo después de instalarla.", "Windows no dejó abrir Vigia.exe (error {0}).", "Suele ser el antivirus.",
        "Vigia tardó más de 2 minutos en abrir por primera vez.", "Suele ser el antivirus revisándola.", "Espera un par de minutos y vuelve a intentarlo.",
        "La versión nueva no arrancó bien en este PC, así que no se instaló.", "La versión nueva no arrancó bien en este PC, así que se dejó la que tenías.", "Tu antivirus bloqueó un archivo de Vigia.",
        "Windows bloqueó Vigia.exe (Control inteligente de aplicaciones o una directiva de este PC).", "Vigia aún no tiene firma de editor, así que esa protección no la deja abrir.", "Windows no dejó abrir Vigia.exe (acceso denegado).",
        "Otro programa tiene abierto un archivo de Vigia; no se cambió nada.", "A veces es el antivirus revisando los archivos nuevos.", "Espera un minuto (o reinicia) y vuelve a intentarlo.",
        "Instalador de Vigia", "Instalador", "Instalar o actualizar Vigia",
        "El instalador de Vigia ya está instalando, reparando o quitando Vigia en otra ventana.", "Espera a que termine y vuelve a intentarlo.",
        "Reportar", "Se abrió GitHub con el error ya escrito: dale a «Create» para enviárnoslo.", "No se pudo abrir el navegador.", "Copia los detalles y pégalos en github.com/JcperezDev/vigia/issues.", "Si quieres, cuéntanos en una línea qué estabas haciendo (instalar, actualizar o quitar Vigia).",
        // permisos de la carpeta de instalación: motivo dicho para el usuario (antes salía la etiqueta «unsafe-install-acl»)
        "el dueño de {0} no es Windows.", "Ahora es «{0}», así que esa cuenta puede cambiar o reemplazar los archivos de Vigia.",
        "Vigia se abre como administrador y no se instala en una carpeta así.", "Abre las Propiedades de esa carpeta, pestaña Seguridad › Avanzada, pon de dueño a Administradores y vuelve a intentarlo.",
        "los permisos de {0} no son los de fábrica de Windows.", "Ahí «{0}» puede cambiar o reemplazar los archivos de Vigia.",
        "Abre las Propiedades de esa carpeta, pestaña Seguridad, quita a «{0}» y vuelve a intentarlo.", "Abre las Propiedades de esa carpeta, pestaña Seguridad, y deja solo a SYSTEM, Administradores y TrustedInstaller.",
        "no pude dejar protegida la carpeta {0}.", "Ahí «{0}» sigue pudiendo cambiar lo que hay dentro.",
        "Cierra Vigia y los programas que estén usando esa carpeta (el antivirus incluido) y vuelve a intentarlo.", "un archivo de la carpeta de Vigia quedó con permisos sueltos: {0}.",
        "{0} es un enlace a otro sitio, y Vigia no se instala a través de un enlace.", "Quita ese enlace y vuelve a intentarlo.",
        "dentro de la carpeta de Vigia hay un enlace a otro sitio: {0}.", "la carpeta {0} tiene demasiados archivos para comprobarlos todos.",
        "Quita Vigia con el «Instalador de Vigia» que tienes en Inicio y vuelve a instalarla.", "no encontré la carpeta {0}, así que no se instaló nada.",
        "Vuelve a intentarlo.", "no pude leer los permisos de la carpeta de Vigia: {0}.",
        "Suele ser el antivirus o un programa con un archivo abierto.", "Cierra lo que tengas abierto, reinicia el PC y vuelve a intentarlo.",
        "los permisos de la carpeta de Vigia no son los que deben ser: {0}.",
        // «Datos de uso» al instalar por primera vez
        "Datos de uso anónimos", "Vigia manda una vez al día qué pantallas usas y los errores que tenga, sin tus archivos, tu nombre ni el del PC. Lo puedes apagar aquí o cuando quieras en Configuración.", "Seguir", "No mandar datos", "Ver privacidad", "No pude guardar «No mandar datos» en la carpeta de Vigia.",
        // «Desinstalar» de Configuración (--purge)
        "¿Quitar Vigia y sus datos?", "Se borran también tus ajustes y las copias de seguridad de Vigia.",
        // C:\ o Archivos de programa con permisos de más: «Arreglar y seguir»
        "¿Arreglo los permisos de {0}?", "En este PC, «{0}» puede borrar o renombrar lo que hay en esa carpeta.", "Windows no viene así, y con eso se podrían cambiar los archivos de Vigia.", "Solo se le quita eso a esa carpeta; lo que hay dentro sigue igual y se guarda cómo estaba.", "Arreglar y seguir", "Ahí «{0}» puede borrar o renombrar lo que hay dentro, y con eso cambiar los archivos de Vigia.", "Abre otra vez el instalador y dale a «Arreglar y seguir»: solo le quita a esa carpeta el permiso de borrar y renombrar.", "no pude arreglar los permisos de {0}.", "Copié los detalles: pégalos en github.com/JcperezDev/vigia/issues.",
    ];

    static readonly Dictionary<string, Dictionary<string, string>> Dicts = new()
    {
        ["en"] = D(
            "", "Checking for updates…", "", "Looking at the latest published version.", "", "Downloading Vigia {0}", "", "Done: Vigia {0}",
            "", "{0} was kept in case you want to go back to it.", "", "Vigia is up to date", "", "You have version {0}, the latest one.",
            "", "Open Vigia", "", "Close", "", "Couldn't finish", "", "Vigia is still as it was.", "", "Installing Vigia {0}", "", "Updating to Vigia {0}",
            "", "Getting the download ready.", "", "You have {0}.", "", "Checking Vigia {0}", "", "Checking the signature: only what Vigia published gets installed.",
            "", "The signature doesn't match.", "", "The file isn't from Vigia's release; nothing was installed.", "", "Preparing Vigia {0}",
            "", "Unpacking.", "", "Don't turn off the PC; it takes a few seconds.", "", "You have shortcuts on the Desktop and in Start.",
            "", "No previous version", "", "The installer keeps the previous version when it updates Vigia.", "", "There isn't one yet.",
            "", "Go back to Vigia {0}?", "", "Go back", "", "Going back to Vigia {0}", "", "Closing Vigia.", "", "{0} was kept as the previous version.",
            "", "Remove Vigia from this PC?", "", "Remove", "", "Removing Vigia", "", "Done: Vigia removed", "", "Only the installer is left; Windows deletes it on the next restart.", "", "Nothing was left in Program Files.",
            "", "Waiting for Vigia to close", "", "Closing Vigia", "", "Cancel", "", "There's no published version yet.",
            "", "This installer was built without a public key.", "", "It'll be kept and you can go back to it.", "", "You now have {0}.",
            "", "Your settings and the backups of what Vigia changed stay in {0}.",
            "", "The connection dropped", "", "Trying again in a few seconds.", "", "The connection to GitHub dropped.", "", "Check your internet and press Try again: the download picks up where it stopped.", "", "Try again", "", "Something went wrong on this PC.", "", "The details are in {0}.",
            "", "There's already a folder {0} that isn't Vigia's.", "", "It isn't touched: move it or delete it yourself and try again.", "", "Some files from the Vigia you removed earlier are still in use.", "", "Restart the PC and try again.",
            "", "Copy details", "", "The details are copied: paste them into a message.", "", "Couldn't copy the details.",
            "", "Your antivirus removed or blocked {0} while unpacking Vigia.", "", "The package arrived complete and with Vigia's signature.", "", "Open your antivirus, restore what it quarantined or add an exception for the Vigia folder in Program Files, and try again.",
            "", "Your antivirus removed {0} from Vigia right after installing it.", "", "Windows didn't let Vigia.exe open (error {0}).", "", "It's usually the antivirus.",
            "", "Vigia took more than 2 minutes to open the first time.", "", "It's usually the antivirus checking it.", "", "Wait a couple of minutes and try again.",
            "", "The new version didn't start properly on this PC, so it wasn't installed.", "", "The new version didn't start properly on this PC, so the one you had was kept.", "", "Your antivirus blocked a Vigia file.",
            "", "Windows blocked Vigia.exe (Smart App Control or a policy on this PC).", "", "Vigia doesn't have a publisher signature yet, so that protection won't let it open.", "", "Windows didn't let Vigia.exe open (access denied).",
            "", "Another program has a Vigia file open; nothing was changed.", "", "Sometimes it's the antivirus checking the new files.", "", "Wait a minute (or restart) and try again.",
            "", "Vigia Installer", "", "Installer", "", "Install or update Vigia",
            "", "The Vigia Installer is already installing, repairing or removing Vigia in another window.", "", "Wait for it to finish and try again.",
            "", "Report", "", "GitHub opened with the error already filled in: press \"Create\" to send it to us.", "", "Couldn't open the browser.", "", "Copy the details and paste them at github.com/JcperezDev/vigia/issues.", "", "If you like, tell us in one line what you were doing (installing, updating or removing Vigia).",
            "", "the owner of {0} isn't Windows.", "", "Right now it's «{0}», so that account can change or replace Vigia's files.",
            "", "Vigia runs as administrator and won't install into a folder like that.", "", "Open that folder's Properties, Security tab › Advanced, set the owner to Administrators and try again.",
            "", "the permissions on {0} aren't the ones Windows ships with.", "", "There «{0}» can change or replace Vigia's files.",
            "", "Open that folder's Properties, Security tab, remove «{0}» and try again.", "", "Open that folder's Properties, Security tab, and leave only SYSTEM, Administrators and TrustedInstaller.",
            "", "I couldn't protect the folder {0}.", "", "There «{0}» can still change what's inside.",
            "", "Close Vigia and any program using that folder (your antivirus too) and try again.", "", "a file in Vigia's folder was left with loose permissions: {0}.",
            "", "{0} is a link to somewhere else, and Vigia doesn't install through a link.", "", "Remove that link and try again.",
            "", "inside Vigia's folder there's a link to somewhere else: {0}.", "", "the folder {0} has too many files to check them all.",
            "", "Remove Vigia with the «Vigia Installer» in Start and install it again.", "", "I couldn't find the folder {0}, so nothing was installed.",
            "", "Try again.", "", "I couldn't read the permissions of Vigia's folder: {0}.",
            "", "It's usually the antivirus or a program with a file open.", "", "Close what you have open, restart the PC and try again.",
            "", "the permissions of Vigia's folder aren't what they should be: {0}.",
            "", "Anonymous usage data", "", "Once a day Vigia sends which screens you use and any errors it hits, without your files, your name or your PC's name. You can turn it off here or anytime in Settings.", "", "Continue", "", "Don't send data", "", "See privacy", "", "I couldn't save «Don't send data» in Vigia's folder.",
            "", "Remove Vigia and its data?", "", "Your settings and Vigia's backups are deleted too.",
            "", "Fix the permissions on {0}?", "", "On this PC, «{0}» can delete or rename what's in that folder.", "", "Windows doesn't come like that, and it would let someone change Vigia's files.", "", "Only that is removed, and only on that folder; what's inside stays the same and the old permissions are saved.", "", "Fix and continue", "", "There, «{0}» can delete or rename what's inside, and with that change Vigia's files.", "", "Open the installer again and choose «Fix and continue»: it only removes the delete and rename permission from that folder.", "", "couldn't fix the permissions on {0}.", "", "I copied the details: paste them at github.com/JcperezDev/vigia/issues."
        ),
        ["pt"] = D(
            "", "Procurando atualizações…", "", "Vendo a última versão publicada.", "", "Baixando Vigia {0}", "", "Pronto: Vigia {0}",
            "", "A {0} ficou guardada caso queira voltar para ela.", "", "O Vigia está em dia", "", "Você tem a versão {0}, que é a mais recente.",
            "", "Abrir Vigia", "", "Fechar", "", "Não deu para terminar", "", "O Vigia continua como estava.", "", "Instalando Vigia {0}", "", "Atualizando para Vigia {0}",
            "", "Preparando o download.", "", "Você tem a {0}.", "", "Verificando Vigia {0}", "", "Conferindo a assinatura: só instala o que o Vigia publicou.",
            "", "A assinatura não confere.", "", "O arquivo não vem da publicação do Vigia; nada foi instalado.", "", "Preparando Vigia {0}",
            "", "Descompactando.", "", "Não desligue o PC; leva alguns segundos.", "", "Você tem atalhos na Área de Trabalho e no Iniciar.",
            "", "Não há versão anterior", "", "O instalador guarda a versão anterior quando atualiza o Vigia.", "", "Ainda não há nenhuma.",
            "", "Voltar para Vigia {0}?", "", "Voltar", "", "Voltando para Vigia {0}", "", "Fechando o Vigia.", "", "A {0} ficou guardada como anterior.",
            "", "Remover o Vigia deste PC?", "", "Remover", "", "Removendo o Vigia", "", "Pronto: Vigia removido", "", "Fica só o instalador; o Windows o apaga na próxima reinicialização.", "", "Não ficou nada em Arquivos de Programas.",
            "", "Esperando o Vigia fechar", "", "Fechando o Vigia", "", "Cancelar", "", "Ainda não há nenhuma versão publicada.",
            "", "Este instalador foi compilado sem chave pública.", "", "Ela fica guardada e você pode voltar para ela.", "", "Agora você tem a {0}.",
            "", "Suas configurações e as cópias do que o Vigia mudou ficam em {0}.",
            "", "A conexão caiu", "", "Tentando de novo em alguns segundos.", "", "A conexão com o GitHub caiu.", "", "Confira sua internet e clique em Tentar de novo: o download continua de onde parou.", "", "Tentar de novo", "", "Algo deu errado neste PC.", "", "Os detalhes ficaram em {0}.",
            "", "Já existe uma pasta {0} que não é do Vigia.", "", "Ela não é tocada: mova ou apague você mesmo e tente de novo.", "", "Ainda há arquivos do Vigia que você removeu antes e eles estão em uso.", "", "Reinicie o PC e tente de novo.",
            "", "Copiar detalhes", "", "Os detalhes foram copiados: cole-os numa mensagem.", "", "Não deu para copiar os detalhes.",
            "", "Seu antivírus removeu ou bloqueou {0} ao descompactar o Vigia.", "", "O pacote chegou inteiro e com a assinatura do Vigia.", "", "Abra seu antivírus, restaure o que ele pôs em quarentena ou adicione uma exceção para a pasta Vigia em Arquivos de Programas, e tente de novo.",
            "", "Seu antivírus removeu {0} do Vigia logo depois de instalar.", "", "O Windows não deixou abrir o Vigia.exe (erro {0}).", "", "Costuma ser o antivírus.",
            "", "O Vigia levou mais de 2 minutos para abrir pela primeira vez.", "", "Costuma ser o antivírus verificando.", "", "Espere uns minutos e tente de novo.",
            "", "A versão nova não iniciou bem neste PC, então não foi instalada.", "", "A versão nova não iniciou bem neste PC, então ficou a que você tinha.", "", "Seu antivírus bloqueou um arquivo do Vigia.",
            "", "O Windows bloqueou o Vigia.exe (Controle Inteligente de Aplicativos ou uma política deste PC).", "", "O Vigia ainda não tem assinatura de editor, então essa proteção não deixa abrir.", "", "O Windows não deixou abrir o Vigia.exe (acesso negado).",
            "", "Outro programa está com um arquivo do Vigia aberto; nada foi alterado.", "", "Às vezes é o antivírus verificando os arquivos novos.", "", "Espere um minuto (ou reinicie) e tente de novo.",
            "", "Instalador do Vigia", "", "Instalador", "", "Instalar ou atualizar o Vigia",
            "", "O Instalador do Vigia já está instalando, reparando ou removendo o Vigia em outra janela.", "", "Espere terminar e tente de novo.",
            "", "Reportar", "", "O GitHub abriu com o erro já escrito: clique em «Create» para enviar para nós.", "", "Não deu para abrir o navegador.", "", "Copie os detalhes e cole em github.com/JcperezDev/vigia/issues.", "", "Se quiser, conte numa linha o que você estava fazendo (instalando, atualizando ou removendo o Vigia).",
            "", "o dono de {0} não é o Windows.", "", "Agora é «{0}», então essa conta pode mudar ou substituir os arquivos do Vigia.",
            "", "O Vigia abre como administrador e não se instala numa pasta assim.", "", "Abra as Propriedades dessa pasta, aba Segurança › Avançadas, coloque Administradores como dono e tente de novo.",
            "", "as permissões de {0} não são as de fábrica do Windows.", "", "Ali «{0}» pode mudar ou substituir os arquivos do Vigia.",
            "", "Abra as Propriedades dessa pasta, aba Segurança, remova «{0}» e tente de novo.", "", "Abra as Propriedades dessa pasta, aba Segurança, e deixe só SYSTEM, Administradores e TrustedInstaller.",
            "", "não consegui deixar a pasta {0} protegida.", "", "Ali «{0}» continua podendo mudar o que está dentro.",
            "", "Feche o Vigia e os programas que estejam usando essa pasta (o antivírus também) e tente de novo.", "", "um arquivo da pasta do Vigia ficou com permissões soltas: {0}.",
            "", "{0} é um link para outro lugar, e o Vigia não se instala através de um link.", "", "Tire esse link e tente de novo.",
            "", "dentro da pasta do Vigia tem um link para outro lugar: {0}.", "", "a pasta {0} tem arquivos demais para conferir todos.",
            "", "Remova o Vigia com o «Instalador do Vigia» que está no Iniciar e instale de novo.", "", "não encontrei a pasta {0}, então nada foi instalado.",
            "", "Tente de novo.", "", "não consegui ler as permissões da pasta do Vigia: {0}.",
            "", "Normalmente é o antivírus ou um programa com um arquivo aberto.", "", "Feche o que estiver aberto, reinicie o PC e tente de novo.",
            "", "as permissões da pasta do Vigia não são as que deveriam ser: {0}.",
            "", "Dados de uso anônimos", "", "Uma vez por dia o Vigia envia quais telas você usa e os erros que tiver, sem seus arquivos, seu nome nem o do PC. Você pode desligar aqui ou quando quiser em Configurações.", "", "Continuar", "", "Não enviar dados", "", "Ver privacidade", "", "Não consegui salvar «Não enviar dados» na pasta do Vigia.",
            "", "Remover o Vigia e os dados?", "", "Suas configurações e os backups do Vigia também são apagados.",
            "", "Corrigir as permissões de {0}?", "", "Neste PC, «{0}» pode apagar ou renomear o que há nessa pasta.", "", "O Windows não vem assim, e com isso daria para trocar os arquivos do Vigia.", "", "Só isso é tirado, e só dessa pasta; o que há dentro continua igual e fica guardado como estava.", "", "Corrigir e continuar", "", "Ali, «{0}» pode apagar ou renomear o que há dentro e, com isso, trocar os arquivos do Vigia.", "", "Abra o instalador de novo e escolha «Corrigir e continuar»: ele só tira dessa pasta a permissão de apagar e renomear.", "", "não consegui corrigir as permissões de {0}.", "", "Copiei os detalhes: cole-os em github.com/JcperezDev/vigia/issues."
        ),
        ["fr"] = D(
            "", "Recherche de mises à jour…", "", "On regarde la dernière version publiée.", "", "Téléchargement de Vigia {0}", "", "Terminé : Vigia {0}",
            "", "La {0} est gardée si tu veux y revenir.", "", "Vigia est à jour", "", "Tu as la version {0}, la plus récente.",
            "", "Ouvrir Vigia", "", "Fermer", "", "Impossible de terminer", "", "Vigia reste comme avant.", "", "Installation de Vigia {0}", "", "Mise à jour vers Vigia {0}",
            "", "Préparation du téléchargement.", "", "Tu as la {0}.", "", "Vérification de Vigia {0}", "", "Vérification de la signature : seul ce que Vigia a publié est installé.",
            "", "La signature ne correspond pas.", "", "Le fichier ne vient pas de la publication de Vigia ; rien n'a été installé.", "", "Préparation de Vigia {0}",
            "", "Décompression.", "", "N'éteins pas le PC ; ça prend quelques secondes.", "", "Tu as des raccourcis sur le Bureau et dans Démarrer.",
            "", "Pas de version précédente", "", "L'installateur garde la version précédente quand il met Vigia à jour.", "", "Il n'y en a pas encore.",
            "", "Revenir à Vigia {0} ?", "", "Revenir", "", "Retour à Vigia {0}", "", "Fermeture de Vigia.", "", "La {0} est gardée comme version précédente.",
            "", "Retirer Vigia de ce PC ?", "", "Retirer", "", "Suppression de Vigia", "", "Terminé : Vigia retiré", "", "Il ne reste que l'installateur ; Windows le supprime au prochain redémarrage.", "", "Il ne reste rien dans Program Files.",
            "", "En attente de la fermeture de Vigia", "", "Fermeture de Vigia", "", "Annuler", "", "Aucune version publiée pour l'instant.",
            "", "Cet installateur a été compilé sans clé publique.", "", "Elle sera gardée et tu pourras y revenir.", "", "Tu as maintenant la {0}.",
            "", "Tes réglages et les sauvegardes de ce que Vigia a changé restent dans {0}.",
            "", "La connexion a été coupée", "", "Nouvel essai dans quelques secondes.", "", "La connexion à GitHub a été coupée.", "", "Vérifie ta connexion et clique sur Réessayer : le téléchargement reprend où il s'est arrêté.", "", "Réessayer", "", "Un problème est survenu sur ce PC.", "", "Les détails sont dans {0}.",
            "", "Il y a déjà un dossier {0} qui n'est pas à Vigia.", "", "On n'y touche pas : déplace-le ou supprime-le toi-même et réessaie.", "", "Des fichiers du Vigia que tu as retiré sont encore utilisés.", "", "Redémarre le PC et réessaie.",
            "", "Copier les détails", "", "Les détails sont copiés : colle-les dans un message.", "", "Impossible de copier les détails.",
            "", "Ton antivirus a supprimé ou bloqué {0} en décompressant Vigia.", "", "Le paquet est arrivé complet et avec la signature de Vigia.", "", "Ouvre ton antivirus, restaure ce qu'il a mis en quarantaine ou ajoute une exception pour le dossier Vigia dans Programmes, puis réessaie.",
            "", "Ton antivirus a supprimé {0} de Vigia juste après l'installation.", "", "Windows n'a pas laissé Vigia.exe s'ouvrir (erreur {0}).", "", "C'est souvent l'antivirus.",
            "", "Vigia a mis plus de 2 minutes à s'ouvrir la première fois.", "", "C'est souvent l'antivirus qui la vérifie.", "", "Attends quelques minutes et réessaie.",
            "", "La nouvelle version n'a pas bien démarré sur ce PC, elle n'a donc pas été installée.", "", "La nouvelle version n'a pas bien démarré sur ce PC, on a donc gardé celle que tu avais.", "", "Ton antivirus a bloqué un fichier de Vigia.",
            "", "Windows a bloqué Vigia.exe (Smart App Control ou une stratégie de ce PC).", "", "Vigia n'a pas encore de signature d'éditeur, donc cette protection ne la laisse pas s'ouvrir.", "", "Windows n'a pas laissé Vigia.exe s'ouvrir (accès refusé).",
            "", "Un autre programme a un fichier de Vigia ouvert ; rien n'a été changé.", "", "Parfois c'est l'antivirus qui vérifie les nouveaux fichiers.", "", "Attends une minute (ou redémarre) et réessaie.",
            "", "Installateur de Vigia", "", "Installateur", "", "Installer ou mettre à jour Vigia",
            "", "L'Installateur de Vigia installe, répare ou retire déjà Vigia dans une autre fenêtre.", "", "Attends qu'il termine et réessaie.",
            "", "Signaler", "", "GitHub s'est ouvert avec l'erreur déjà écrite : clique sur «Create» pour nous l'envoyer.", "", "Impossible d'ouvrir le navigateur.", "", "Copie les détails et colle-les sur github.com/JcperezDev/vigia/issues.", "", "Si tu veux, dis-nous en une ligne ce que tu faisais (installer, mettre à jour ou retirer Vigia).",
            "", "le propriétaire de {0} n'est pas Windows.", "", "C'est «{0}» maintenant, donc ce compte peut modifier ou remplacer les fichiers de Vigia.",
            "", "Vigia s'ouvre en administrateur et ne s'installe pas dans un dossier comme ça.", "", "Ouvre les Propriétés de ce dossier, onglet Sécurité › Avancé, mets Administrateurs comme propriétaire et réessaie.",
            "", "les autorisations de {0} ne sont pas celles d'origine de Windows.", "", "Là «{0}» peut modifier ou remplacer les fichiers de Vigia.",
            "", "Ouvre les Propriétés de ce dossier, onglet Sécurité, retire «{0}» et réessaie.", "", "Ouvre les Propriétés de ce dossier, onglet Sécurité, et ne laisse que SYSTEM, Administrateurs et TrustedInstaller.",
            "", "je n'ai pas pu protéger le dossier {0}.", "", "Là «{0}» peut toujours modifier ce qu'il y a dedans.",
            "", "Ferme Vigia et les programmes qui utilisent ce dossier (l'antivirus aussi) et réessaie.", "", "un fichier du dossier de Vigia est resté avec des autorisations en trop : {0}.",
            "", "{0} est un lien vers un autre endroit, et Vigia ne s'installe pas à travers un lien.", "", "Enlève ce lien et réessaie.",
            "", "dans le dossier de Vigia il y a un lien vers un autre endroit : {0}.", "", "le dossier {0} a trop de fichiers pour les vérifier tous.",
            "", "Retire Vigia avec l'«Installateur Vigia» du menu Démarrer et réinstalle-le.", "", "je n'ai pas trouvé le dossier {0}, donc rien n'a été installé.",
            "", "Réessaie.", "", "je n'ai pas pu lire les autorisations du dossier de Vigia : {0}.",
            "", "C'est souvent l'antivirus ou un programme avec un fichier ouvert.", "", "Ferme ce que tu as ouvert, redémarre le PC et réessaie.",
            "", "les autorisations du dossier de Vigia ne sont pas celles qu'il faut : {0}.",
            "", "Données d'utilisation anonymes", "", "Une fois par jour, Vigia envoie les écrans que vous utilisez et les erreurs qu'il rencontre, sans vos fichiers, votre nom ni celui du PC. Vous pouvez le désactiver ici ou quand vous voulez dans Paramètres.", "", "Continuer", "", "Ne pas envoyer de données", "", "Voir la confidentialité", "", "Je n'ai pas pu enregistrer « Ne pas envoyer de données » dans le dossier de Vigia.",
            "", "Supprimer Vigia et ses données ?", "", "Vos réglages et les sauvegardes de Vigia sont aussi supprimés.",
            "", "Corriger les autorisations de {0} ?", "", "Sur ce PC, «{0}» peut supprimer ou renommer ce qu’il y a dans ce dossier.", "", "Windows n’est pas livré ainsi, et cela permettrait de modifier les fichiers de Vigia.", "", "Seul ce droit est retiré, et seulement sur ce dossier ; son contenu ne change pas et l’état d’avant est gardé.", "", "Corriger et continuer", "", "Là, «{0}» peut supprimer ou renommer ce qu’il contient, et ainsi modifier les fichiers de Vigia.", "", "Rouvrez l’installateur et choisissez «Corriger et continuer» : il retire seulement à ce dossier le droit de supprimer et de renommer.", "", "impossible de corriger les autorisations de {0}.", "", "J’ai copié les détails : collez-les sur github.com/JcperezDev/vigia/issues."
        ),
        ["de"] = D(
            "", "Suche nach Updates…", "", "Prüfe die neueste veröffentlichte Version.", "", "Lade Vigia {0} herunter", "", "Fertig: Vigia {0}",
            "", "{0} bleibt gespeichert, falls du zurück willst.", "", "Vigia ist aktuell", "", "Du hast Version {0}, die neueste.",
            "", "Vigia öffnen", "", "Schließen", "", "Konnte nicht fertig werden", "", "Vigia bleibt, wie es war.", "", "Installiere Vigia {0}", "", "Aktualisiere auf Vigia {0}",
            "", "Bereite den Download vor.", "", "Du hast {0}.", "", "Prüfe Vigia {0}", "", "Prüfe die Signatur: Installiert wird nur, was Vigia veröffentlicht hat.",
            "", "Die Signatur stimmt nicht.", "", "Die Datei stammt nicht aus Vigias Veröffentlichung; nichts wurde installiert.", "", "Bereite Vigia {0} vor",
            "", "Entpacke.", "", "Schalte den PC nicht aus; das dauert ein paar Sekunden.", "", "Du hast Verknüpfungen auf dem Desktop und im Startmenü.",
            "", "Keine vorherige Version", "", "Der Installer behält die vorherige Version, wenn er Vigia aktualisiert.", "", "Noch gibt es keine.",
            "", "Zurück zu Vigia {0}?", "", "Zurück", "", "Gehe zurück zu Vigia {0}", "", "Schließe Vigia.", "", "{0} bleibt als vorherige Version gespeichert.",
            "", "Vigia von diesem PC entfernen?", "", "Entfernen", "", "Entferne Vigia", "", "Fertig: Vigia entfernt", "", "Nur der Installer bleibt; Windows löscht ihn beim nächsten Neustart.", "", "In Programme ist nichts übrig geblieben.",
            "", "Warte, bis Vigia geschlossen ist", "", "Schließe Vigia", "", "Abbrechen", "", "Es gibt noch keine veröffentlichte Version.",
            "", "Dieser Installer wurde ohne öffentlichen Schlüssel gebaut.", "", "Sie bleibt gespeichert und du kannst zu ihr zurück.", "", "Jetzt hast du {0}.",
            "", "Deine Einstellungen und die Sicherungen von Vigias Änderungen bleiben in {0}.",
            "", "Die Verbindung ist abgebrochen", "", "Neuer Versuch in ein paar Sekunden.", "", "Die Verbindung zu GitHub ist abgebrochen.", "", "Prüfe dein Internet und klicke auf Erneut versuchen: Der Download macht dort weiter, wo er aufgehört hat.", "", "Erneut versuchen", "", "Auf diesem PC ist etwas schiefgelaufen.", "", "Die Details stehen in {0}.",
            "", "Es gibt schon einen Ordner {0}, der nicht von Vigia ist.", "", "Er wird nicht angefasst: Verschiebe oder lösche ihn selbst und versuche es erneut.", "", "Dateien des Vigia, das du entfernt hast, werden noch verwendet.", "", "Starte den PC neu und versuche es erneut.",
            "", "Details kopieren", "", "Die Details sind kopiert: Füge sie in eine Nachricht ein.", "", "Die Details konnten nicht kopiert werden.",
            "", "Dein Virenschutz hat {0} beim Entpacken von Vigia entfernt oder blockiert.", "", "Das Paket kam vollständig und mit der Signatur von Vigia an.", "", "Öffne deinen Virenschutz, stelle wieder her, was er in Quarantäne verschoben hat, oder füge eine Ausnahme für den Ordner Vigia unter Programme hinzu, und versuche es erneut.",
            "", "Dein Virenschutz hat {0} direkt nach der Installation aus Vigia entfernt.", "", "Windows hat Vigia.exe nicht öffnen lassen (Fehler {0}).", "", "Meist ist es der Virenschutz.",
            "", "Vigia hat beim ersten Start länger als 2 Minuten gebraucht.", "", "Meist prüft sie gerade der Virenschutz.", "", "Warte ein paar Minuten und versuche es erneut.",
            "", "Die neue Version ist auf diesem PC nicht richtig gestartet, deshalb wurde sie nicht installiert.", "", "Die neue Version ist auf diesem PC nicht richtig gestartet, deshalb bleibt deine bisherige.", "", "Dein Virenschutz hat eine Datei von Vigia blockiert.",
            "", "Windows hat Vigia.exe blockiert (Intelligente App-Steuerung oder eine Richtlinie dieses PCs).", "", "Vigia hat noch keine Herausgebersignatur, deshalb lässt dieser Schutz sie nicht starten.", "", "Windows hat Vigia.exe nicht öffnen lassen (Zugriff verweigert).",
            "", "Ein anderes Programm hat eine Datei von Vigia geöffnet; es wurde nichts geändert.", "", "Manchmal prüft der Virenschutz gerade die neuen Dateien.", "", "Warte eine Minute (oder starte neu) und versuche es erneut.",
            "", "Vigia-Installer", "", "Installer", "", "Vigia installieren oder aktualisieren",
            "", "Der Vigia-Installer installiert, repariert oder entfernt Vigia schon in einem anderen Fenster.", "", "Warte, bis er fertig ist, und versuche es erneut.",
            "", "Melden", "", "GitHub ist mit dem Fehler schon ausgefüllt geöffnet: Klicke auf «Create», um ihn uns zu schicken.", "", "Der Browser konnte nicht geöffnet werden.", "", "Kopiere die Details und füge sie auf github.com/JcperezDev/vigia/issues ein.", "", "Wenn du magst, schreib uns in einer Zeile, was du gerade gemacht hast (Vigia installieren, aktualisieren oder entfernen).",
            "", "der Besitzer von {0} ist nicht Windows.", "", "Jetzt ist es «{0}», also kann dieses Konto die Dateien von Vigia ändern oder ersetzen.",
            "", "Vigia startet als Administrator und wird nicht in so einem Ordner installiert.", "", "Öffne die Eigenschaften dieses Ordners, Reiter Sicherheit › Erweitert, setze Administratoren als Besitzer und versuche es erneut.",
            "", "die Berechtigungen von {0} sind nicht die von Windows.", "", "Dort kann «{0}» die Dateien von Vigia ändern oder ersetzen.",
            "", "Öffne die Eigenschaften dieses Ordners, Reiter Sicherheit, entferne «{0}» und versuche es erneut.", "", "Öffne die Eigenschaften dieses Ordners, Reiter Sicherheit, und lasse nur SYSTEM, Administratoren und TrustedInstaller.",
            "", "ich konnte den Ordner {0} nicht schützen.", "", "Dort kann «{0}» weiterhin ändern, was drin ist.",
            "", "Schließe Vigia und die Programme, die diesen Ordner benutzen (auch den Virenschutz), und versuche es erneut.", "", "eine Datei im Vigia-Ordner hat lose Berechtigungen: {0}.",
            "", "{0} ist eine Verknüpfung auf einen anderen Ort, und Vigia wird nicht über eine Verknüpfung installiert.", "", "Entferne diese Verknüpfung und versuche es erneut.",
            "", "im Vigia-Ordner gibt es eine Verknüpfung auf einen anderen Ort: {0}.", "", "der Ordner {0} hat zu viele Dateien, um alle zu prüfen.",
            "", "Entferne Vigia mit dem «Vigia-Installer» im Startmenü und installiere es neu.", "", "ich habe den Ordner {0} nicht gefunden, es wurde nichts installiert.",
            "", "Versuche es erneut.", "", "ich konnte die Berechtigungen des Vigia-Ordners nicht lesen: {0}.",
            "", "Meistens ist es der Virenschutz oder ein Programm mit einer offenen Datei.", "", "Schließe, was offen ist, starte den PC neu und versuche es erneut.",
            "", "die Berechtigungen des Vigia-Ordners sind nicht die richtigen: {0}.",
            "", "Anonyme Nutzungsdaten", "", "Einmal am Tag schickt Vigia, welche Seiten du nutzt und welche Fehler auftreten, ohne deine Dateien, deinen Namen oder den des PCs. Du kannst es hier oder jederzeit in den Einstellungen ausschalten.", "", "Weiter", "", "Keine Daten senden", "", "Datenschutz ansehen", "", "Ich konnte «Keine Daten senden» nicht im Vigia-Ordner speichern.",
            "", "Vigia und seine Daten entfernen?", "", "Deine Einstellungen und Vigias Sicherungen werden ebenfalls gelöscht.",
            "", "Berechtigungen von {0} reparieren?", "", "Auf diesem PC kann «{0}» löschen oder umbenennen, was in diesem Ordner liegt.", "", "So kommt Windows nicht, und damit ließen sich Vigias Dateien ändern.", "", "Nur das wird entfernt, und nur bei diesem Ordner; der Inhalt bleibt gleich und der alte Stand wird gespeichert.", "", "Reparieren und weiter", "", "Dort kann «{0}» löschen oder umbenennen, was darin liegt, und so Vigias Dateien ändern.", "", "Öffne das Installationsprogramm erneut und wähle «Reparieren und weiter»: Es entfernt bei diesem Ordner nur das Recht zum Löschen und Umbenennen.", "", "die Berechtigungen von {0} ließen sich nicht reparieren.", "", "Ich habe die Details kopiert: Füge sie auf github.com/JcperezDev/vigia/issues ein."
        ),
    };
}
