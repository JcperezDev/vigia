'use strict';
// Textos de «Datos de uso» (el interruptor de Configuración, el botón «Ver» y la respuesta de la ayuda).
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-datos-de-uso.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Datos de uso": ["Usage data", "Dados de uso", "Données d\u2019usage", "Nutzungsdaten"],
  "Enviar datos de uso an\u00f3nimos": ["Send anonymous usage data", "Enviar dados de uso an\u00f4nimos", "Envoyer des donn\u00e9es d\u2019usage anonymes", "Anonyme Nutzungsdaten senden"],
  "Una vez al d\u00eda VigiaPC env\u00eda qu\u00e9 pantallas y funciones usas, cu\u00e1nto tiempo la tuviste abierta, tu versi\u00f3n de Windows y la de VigiaPC. Si algo falla, env\u00eda el error, y as\u00ed se arregla. Nunca env\u00eda tus archivos, tus carpetas, tu nombre de usuario ni el de tu PC. Si lo apagas, no se cuenta ni se guarda nada.": [
    "Once a day VigiaPC sends which screens and features you use, how long you had it open, your Windows version and the VigiaPC version. If something fails, it sends the error, and that\u2019s how it gets fixed. It never sends your files, your folders, your user name or your PC name. If you turn it off, nothing is counted or stored.",
    "Uma vez por dia o VigiaPC envia quais telas e fun\u00e7\u00f5es voc\u00ea usa, quanto tempo deixou o app aberto, sua vers\u00e3o do Windows e a do VigiaPC. Se algo falhar, envia o erro, e assim ele \u00e9 corrigido. Nunca envia seus arquivos, suas pastas, seu nome de usu\u00e1rio nem o do seu PC. Se voc\u00ea desligar, nada \u00e9 contado nem guardado.",
    "Une fois par jour, VigiaPC envoie quels \u00e9crans et quelles fonctions vous utilisez, combien de temps vous l\u2019avez laiss\u00e9 ouvert, votre version de Windows et celle de VigiaPC. Si quelque chose plante, il envoie l\u2019erreur, et c\u2019est ainsi que c\u2019est corrig\u00e9. Il n\u2019envoie jamais vos fichiers, vos dossiers, votre nom d\u2019utilisateur ni celui de votre PC. Si vous le d\u00e9sactivez, rien n\u2019est compt\u00e9 ni conserv\u00e9.",
    "Einmal am Tag sendet VigiaPC, welche Bildschirme und Funktionen du benutzt, wie lange die App offen war, deine Windows-Version und die VigiaPC-Version. Wenn etwas schiefgeht, sendet sie den Fehler, und so wird er behoben. Sie sendet niemals deine Dateien, deine Ordner, deinen Benutzernamen oder den deines PCs. Wenn du es ausschaltest, wird nichts gez\u00e4hlt und nichts gespeichert."
  ],
  "Lo que se env\u00eda": ["What gets sent", "O que \u00e9 enviado", "Ce qui est envoy\u00e9", "Was gesendet wird"],
  "Exactamente lo que sale de tu PC, palabra por palabra.": [
    "Exactly what leaves your PC, word for word.",
    "Exatamente o que sai do seu PC, palavra por palavra.",
    "Exactement ce qui sort de votre PC, mot pour mot.",
    "Genau das, was deinen PC verl\u00e4sst, Wort f\u00fcr Wort."
  ],
  "Ver": ["Show", "Ver", "Voir", "Zeigen"],
  "Nada todav\u00eda: a\u00fan no hay nada que enviar.": [
    "Nothing yet: there\u2019s nothing to send.",
    "Nada ainda: n\u00e3o h\u00e1 nada para enviar.",
    "Rien pour l\u2019instant : il n\u2019y a rien \u00e0 envoyer.",
    "Noch nichts: Es gibt nichts zu senden."
  ],
  "Nada: los datos de uso est\u00e1n apagados.": [
    "Nothing: usage data is off.",
    "Nada: os dados de uso est\u00e3o desligados.",
    "Rien : les donn\u00e9es d\u2019usage sont d\u00e9sactiv\u00e9es.",
    "Nichts: Die Nutzungsdaten sind aus."
  ],
  "Apagado. Se borr\u00f3 lo que estaba guardado.": [
    "Off. Whatever was stored has been deleted.",
    "Desligado. O que estava guardado foi apagado.",
    "D\u00e9sactiv\u00e9. Ce qui \u00e9tait conserv\u00e9 a \u00e9t\u00e9 supprim\u00e9.",
    "Aus. Was gespeichert war, wurde gel\u00f6scht."
  ],
  "Actualizaciones, inicio con Windows, datos de uso e idioma.": [
    "Updates, start with Windows, usage data and language.",
    "Atualiza\u00e7\u00f5es, iniciar com o Windows, dados de uso e idioma.",
    "Mises \u00e0 jour, d\u00e9marrage avec Windows, donn\u00e9es d\u2019usage et langue.",
    "Updates, Start mit Windows, Nutzungsdaten und Sprache."
  ],
  "Si algo falla, copia el reporte y p\u00e9galo en el chat de soporte. Este reporte no se env\u00eda solo: lo copias t\u00fa, y tu nombre de usuario sale tapado.": [
    "If something goes wrong, copy the report and paste it in the support chat. This report isn\u2019t sent on its own: you copy it, and your user name is hidden.",
    "Se algo der errado, copie o relat\u00f3rio e cole no chat de suporte. Este relat\u00f3rio n\u00e3o \u00e9 enviado sozinho: voc\u00ea o copia, e seu nome de usu\u00e1rio sai escondido.",
    "Si quelque chose ne va pas, copiez le rapport et collez-le dans le chat du support. Ce rapport n\u2019est pas envoy\u00e9 tout seul : c\u2019est vous qui le copiez, et votre nom d\u2019utilisateur est masqu\u00e9.",
    "Wenn etwas schiefgeht, kopiere den Bericht und f\u00fcge ihn im Support-Chat ein. Dieser Bericht wird nicht von selbst gesendet: Du kopierst ihn, und dein Benutzername ist abgedeckt."
  ],
  "No. VigiaPC no pide correo ni registro, y nada de lo que env\u00eda dice qui\u00e9n eres: datos de uso an\u00f3nimos una vez al d\u00eda (los apagas en Configuraci\u00f3n \u203a Datos de uso), la pregunta a GitHub de si hay versi\u00f3n nueva y, si pulsas \u00abMedir velocidad\u00bb en Red, datos de prueba con el servidor de velocidad de Cloudflare.": [
    "No. VigiaPC asks for no email and no sign-up, and nothing it sends says who you are: anonymous usage data once a day (turn it off in Settings \u203a Usage data), the question to GitHub about a new version and, if you press \u201cTest speed\u201d in Network, test data with Cloudflare\u2019s speed server.",
    "N\u00e3o. O VigiaPC n\u00e3o pede e-mail nem cadastro, e nada do que envia diz quem voc\u00ea \u00e9: dados de uso an\u00f4nimos uma vez por dia (desligue em Ajustes \u203a Dados de uso), a pergunta ao GitHub se h\u00e1 vers\u00e3o nova e, se voc\u00ea tocar em \u201cMedir velocidade\u201d em Rede, dados de teste com o servidor de velocidade da Cloudflare.",
    "Non. VigiaPC ne demande ni e-mail ni inscription, et rien de ce qu\u2019il envoie ne dit qui vous \u00eates : des donn\u00e9es d\u2019usage anonymes une fois par jour (d\u00e9sactivables dans R\u00e9glages \u203a Donn\u00e9es d\u2019usage), la question \u00e0 GitHub sur une nouvelle version et, si vous cliquez sur \u00ab Mesurer le d\u00e9bit \u00bb dans R\u00e9seau, des donn\u00e9es de test avec le serveur de d\u00e9bit de Cloudflare.",
    "Nein. VigiaPC verlangt keine E-Mail und keine Anmeldung, und nichts von dem, was es sendet, sagt, wer du bist: einmal am Tag anonyme Nutzungsdaten (abschaltbar in Einstellungen \u203a Nutzungsdaten), die Frage an GitHub nach einer neuen Version und, wenn du unter Netzwerk \u201eGeschwindigkeit messen\u201c dr\u00fcckst, Testdaten mit dem Geschwindigkeitsserver von Cloudflare."
  ],
};
// Lo que nunca ve una persona: cabeceras HTTP y lo que se apunta en ui.log (va en español a propósito,
// como el reporte de soporte). Se deja igual en los cuatro idiomas para que i18n-check no lo cuente como olvido.
const IGUAL = [
  "Authorization", "Bearer", "Prefer",
  "datos de uso:", "datos de uso: {0} \u00b7 canal {1} \u00b7 destino {2}",
  "enviado ({0} errores{1})", "+ uso", "no se pudo (", "[] // no se pudo leer lo pendiente:",
];

['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    data[es] = tr[i]; n++;
  }
  for (const es of IGUAL) { data[es] = es; n++; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
