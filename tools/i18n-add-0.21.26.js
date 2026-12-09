'use strict';
// Novedades 0.21.26. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.26.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Desinstalar desde Configuración, Novedades en tu idioma y un instalador que arregla los permisos": [
    "Uninstall from Settings, What's new in your language and an installer that fixes permissions",
    "Desinstalar pelas Configurações, Novidades no seu idioma e um instalador que corrige as permissões",
    "Désinstaller depuis les Paramètres, Nouveautés dans votre langue et un installateur qui corrige les autorisations",
    "Deinstallieren in den Einstellungen, Neuigkeiten in deiner Sprache und ein Installationsprogramm, das Berechtigungen repariert"
  ],
  "Configuración › Soporte: botón «Desinstalar Vigia». Quita la app, su carpeta y tus datos (ajustes, copias y registros). Los cambios que hizo en Windows se quedan: si quieres deshacerlos, hazlo antes en Copias de seguridad.": [
    "Settings › Support: «Uninstall Vigia» button. It removes the app, its folder and your data (settings, backups and logs). The changes it made to Windows stay: if you want to undo them, do it first in Backups.",
    "Configurações › Suporte: botão «Desinstalar o Vigia». Remove o app, a pasta dele e seus dados (ajustes, backups e registros). As mudanças que ele fez no Windows ficam: se quiser desfazê-las, faça antes em Backups.",
    "Paramètres › Assistance : bouton «Désinstaller Vigia». Il supprime l’app, son dossier et vos données (réglages, sauvegardes et journaux). Les changements faits dans Windows restent : pour les annuler, faites-le d’abord dans Sauvegardes.",
    "Einstellungen › Support: Schaltfläche «Vigia deinstallieren». Entfernt die App, ihren Ordner und deine Daten (Einstellungen, Backups und Protokolle). Die Änderungen an Windows bleiben: Wenn du sie rückgängig machen willst, tu das vorher unter Backups."
  ],
  "Configuración: menos texto y cuatro grupos: Actualizaciones, General, Datos de uso y Soporte.": [
    "Settings: less text and four groups: Updates, General, Usage data and Support.",
    "Configurações: menos texto e quatro grupos: Atualizações, Geral, Dados de uso e Suporte.",
    "Paramètres : moins de texte et quatre groupes : Mises à jour, Général, Données d’usage et Assistance.",
    "Einstellungen: weniger Text und vier Gruppen: Updates, Allgemein, Nutzungsdaten und Support."
  ],
  "Novedades: todos los textos salen en el idioma de la app. Desde esta versión, el aviso de la próxima actualización también.": [
    "What's new: every text shows in the app's language. From this version on, the notice for the next update does too.",
    "Novidades: todos os textos aparecem no idioma do app. A partir desta versão, o aviso da próxima atualização também.",
    "Nouveautés : tous les textes s’affichent dans la langue de l’app. À partir de cette version, l’avis de la prochaine mise à jour aussi.",
    "Neuigkeiten: Alle Texte erscheinen in der Sprache der App. Ab dieser Version auch der Hinweis auf das nächste Update."
  ],
  "Instalador: si C:\\ o Archivos de programa tienen permisos de más, ya no se para. Te ofrece «Arreglar y seguir», que solo cambia esa carpeta y guarda cómo estaba.": [
    "Installer: if C:\\ or Program Files has too many permissions, it no longer stops. It offers «Fix and continue», which only changes that folder and saves how it was.",
    "Instalador: se C:\\ ou Arquivos de Programas tiverem permissões demais, ele não para mais. Oferece «Corrigir e continuar», que só muda essa pasta e guarda como estava.",
    "Installateur : si C:\\ ou Program Files a trop d’autorisations, il ne s’arrête plus. Il propose «Corriger et continuer», qui ne change que ce dossier et garde l’état d’avant.",
    "Installationsprogramm: Wenn C:\\ oder Programme zu viele Berechtigungen hat, bricht es nicht mehr ab. Es bietet «Reparieren und weiter» an, das nur diesen Ordner ändert und den alten Stand speichert."
  ],
  "Instalador: si el navegador no se abre al reportar un error, los detalles se copian solos.": [
    "Installer: if the browser doesn't open when you report an error, the details are copied for you.",
    "Instalador: se o navegador não abrir ao reportar um erro, os detalhes são copiados sozinhos.",
    "Installateur : si le navigateur ne s’ouvre pas quand vous signalez une erreur, les détails sont copiés tout seuls.",
    "Installationsprogramm: Wenn sich der Browser beim Melden eines Fehlers nicht öffnet, werden die Details automatisch kopiert."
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
