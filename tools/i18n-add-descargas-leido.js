'use strict';
// Limpieza: «Descargas de hace más de 30 días» (a la Papelera) y «Lo medido» de los ajustes que salen sin poner
// (qué valor de registro se leyó y de qué cuenta). Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-descargas-leido.js < /dev/null   (después de i18n-extract)
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Descargas de hace más de 30 días": ["Downloads older than 30 days", "Downloads com mais de 30 dias", "Téléchargements de plus de 30 jours", "Downloads, die älter als 30 Tage sind"],
  "Con precaución: son tus archivos. Solo entra lo que bajaste hace más de 30 días y no ha cambiado desde entonces. Va a la Papelera, así que se puede recuperar; el espacio se libera cuando la vacíes": [
    "Use with care: these are your files. Only what you downloaded more than 30 days ago and hasn't changed since is included. It goes to the Recycle Bin, so it can be recovered; the space is freed when you empty it",
    "Com cuidado: são os seus arquivos. Só entra o que você baixou há mais de 30 dias e não mudou desde então. Vai para a Lixeira, então dá para recuperar; o espaço é liberado quando você a esvaziar",
    "Avec prudence : ce sont vos fichiers. Seul ce que vous avez téléchargé il y a plus de 30 jours et qui n'a pas changé depuis est inclus. Tout va dans la Corbeille, donc récupérable ; l'espace se libère quand vous la videz",
    "Mit Vorsicht: Das sind deine Dateien. Es zählt nur, was du vor mehr als 30 Tagen heruntergeladen hast und was sich seitdem nicht geändert hat. Es kommt in den Papierkorb und lässt sich wiederherstellen; der Platz wird frei, wenn du ihn leerst"
  ],
  "{0} archivos y carpetas": ["{0} files and folders", "{0} arquivos e pastas", "{0} fichiers et dossiers", "{0} Dateien und Ordner"],
  "Ver lo más grande": ["See the largest items", "Ver os maiores", "Voir les plus volumineux", "Die größten anzeigen"],
  "De Descargas, {0} a la Papelera ({1}): ese espacio se libera cuando la vacíes.": [
    "From Downloads, {0} moved to the Recycle Bin ({1}): that space is freed when you empty it.",
    "De Downloads, {0} para a Lixeira ({1}): esse espaço é liberado quando você a esvaziar.",
    "De Téléchargements, {0} vers la Corbeille ({1}) : cet espace se libère quand vous la videz.",
    "Aus Downloads {0} in den Papierkorb ({1}): Der Platz wird frei, wenn du ihn leerst."
  ],
  "{0} se saltaron.": ["{0} were skipped.", "{0} foram pulados.", "{0} ignorés.", "{0} übersprungen."],
  "{0} = {1} (así cuenta como puesto).": ["{0} = {1} (this counts as applied).", "{0} = {1} (assim conta como aplicado).", "{0} = {1} (compte comme appliqué).", "{0} = {1} (zählt so als angewendet)."],
  "{0} = {1} (puesto sería {2}).": ["{0} = {1} (applied would be {2}).", "{0} = {1} (aplicado seria {2}).", "{0} = {1} (appliqué, ce serait {2}).", "{0} = {1} (angewendet wäre {2})."],
  "{0} = {1} (puesto sería que no exista).": ["{0} = {1} (applied would mean it doesn't exist).", "{0} = {1} (aplicado seria não existir).", "{0} = {1} (appliqué, il n'existerait pas).", "{0} = {1} (angewendet hieße: nicht vorhanden)."],
  "{0}: no existe (así cuenta como puesto).": ["{0}: doesn't exist (this counts as applied).", "{0}: não existe (assim conta como aplicado).", "{0} : n'existe pas (compte comme appliqué).", "{0}: nicht vorhanden (zählt so als angewendet)."],
  "{0}: no existe.": ["{0}: doesn't exist.", "{0}: não existe.", "{0} : n'existe pas.", "{0}: nicht vorhanden."],
  "Registro leído: el de tu cuenta.": ["Registry read: your account's.", "Registro lido: o da sua conta.", "Registre lu : celui de votre compte.", "Gelesene Registrierung: die deines Kontos."],
  "Registro leído: el de quien tiene la sesión abierta; VigiaPC corre con otra cuenta de administrador.": [
    "Registry read: that of the signed-in user; VigiaPC is running under a different administrator account.",
    "Registro lido: o de quem está com a sessão aberta; o VigiaPC está rodando com outra conta de administrador.",
    "Registre lu : celui de la personne dont la session est ouverte ; VigiaPC s'exécute avec un autre compte administrateur.",
    "Gelesene Registrierung: die des angemeldeten Benutzers; VigiaPC läuft unter einem anderen Administratorkonto."
  ],
  "Registro leído: el de la cuenta con la que corre VigiaPC, que no es la de la sesión abierta. Lo que marca puede no ser lo tuyo.": [
    "Registry read: that of the account VigiaPC is running under, which isn't the signed-in one. What it shows may not be your settings.",
    "Registro lido: o da conta com que o VigiaPC está rodando, que não é a da sessão aberta. O que ele mostra pode não ser o seu.",
    "Registre lu : celui du compte sous lequel VigiaPC s'exécute, qui n'est pas celui de la session ouverte. Ce qui s'affiche n'est peut-être pas le vôtre.",
    "Gelesene Registrierung: die des Kontos, unter dem VigiaPC läuft – nicht die des angemeldeten Benutzers. Die Anzeige passt vielleicht nicht zu deinen Einstellungen."
  ],
  "Registro leído: el de la cuenta con la que corre VigiaPC; no se pudo saber quién tiene la sesión abierta.": [
    "Registry read: that of the account VigiaPC is running under; it couldn't tell who is signed in.",
    "Registro lido: o da conta com que o VigiaPC está rodando; não deu para saber quem está com a sessão aberta.",
    "Registre lu : celui du compte sous lequel VigiaPC s'exécute ; impossible de savoir qui a la session ouverte.",
    "Gelesene Registrierung: die des Kontos, unter dem VigiaPC läuft; wer angemeldet ist, ließ sich nicht feststellen."
  ],
  "VigiaPC {0} en Windows compilación {1}.": ["VigiaPC {0} on Windows build {1}.", "VigiaPC {0} no Windows compilação {1}.", "VigiaPC {0} sous Windows build {1}.", "VigiaPC {0} unter Windows-Build {1}."],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
