'use strict';
// Novedades 0.21.19 (instalador que termina siempre, botón Reportar). node.exe tools/i18n-add-0.21.19.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Instalador que termina siempre al actualizar": [
    "Installer that always finishes when updating",
    "Instalador que sempre termina ao atualizar",
    "Un installateur qui va toujours au bout des mises à jour",
    "Installer, der beim Aktualisieren immer fertig wird"
  ],
  "Instalador: al actualizar desde una versión antigua (0.21.16 o anterior) podía pararse con «No se pudo terminar» y dejar Vigia como estaba. Ya no pasa: el instalador tiene todo lo que necesita cargado desde el principio y no se mueve mientras trabaja.": [
    "Installer: updating from an old version (0.21.16 or earlier) could stop with “Couldn't finish” and leave Vigia as it was. Not anymore: the installer loads everything it needs at the start and doesn't move itself while it works.",
    "Instalador: ao atualizar de uma versão antiga (0.21.16 ou anterior) podia parar com «Não deu para terminar» e deixar o Vigia como estava. Não acontece mais: o instalador carrega tudo o que precisa desde o início e não se move enquanto trabalha.",
    "Installateur : la mise à jour depuis une ancienne version (0.21.16 ou antérieure) pouvait s’arrêter sur « Impossible de terminer » et laisser Vigia tel quel. C’est fini : l’installateur charge tout ce dont il a besoin dès le début et ne se déplace pas pendant qu’il travaille.",
    "Installer: Beim Aktualisieren von einer alten Version (0.21.16 oder älter) konnte er mit „Konnte nicht fertig werden“ stehen bleiben und Vigia unverändert lassen. Das passiert nicht mehr: Der Installer lädt alles Nötige gleich am Anfang und verschiebt sich nicht, während er arbeitet."
  ],
  "Instalador: si algo falla, el botón «Reportar» abre un aviso en GitHub con el error ya escrito para que lo arreglemos rápido. Tu nombre de usuario sale tapado y no se envía nada hasta que tú lo publicas.": [
    "Installer: if something goes wrong, the “Report” button opens a GitHub issue with the error already filled in so we can fix it fast. Your user name is hidden and nothing is sent until you post it.",
    "Instalador: se algo der errado, o botão «Reportar» abre um aviso no GitHub com o erro já escrito para a gente corrigir rápido. Seu nome de usuário fica oculto e nada é enviado até você publicar.",
    "Installateur : en cas de problème, le bouton « Signaler » ouvre un ticket GitHub avec l’erreur déjà remplie pour que nous la corrigions vite. Votre nom d’utilisateur est masqué et rien n’est envoyé tant que vous ne le publiez pas.",
    "Installer: Wenn etwas schiefgeht, öffnet die Schaltfläche „Melden“ ein GitHub-Issue mit dem bereits eingetragenen Fehler, damit wir ihn schnell beheben. Dein Benutzername ist verborgen, und nichts wird gesendet, bevor du es veröffentlichst."
  ]
};
const known = new Set();
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en changelog.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
