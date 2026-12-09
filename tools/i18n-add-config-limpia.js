'use strict';
// Configuración más limpia y «Desinstalar Vigia». Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-config-limpia.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'Se comprueba la firma antes de instalar.': [
    'The signature is checked before installing.',
    'A assinatura é verificada antes de instalar.',
    'La signature est vérifiée avant l’installation.',
    'Die Signatur wird vor der Installation geprüft.'],
  'General': ['General', 'Geral', 'Général', 'Allgemein'],
  'Idioma': ['Language', 'Idioma', 'Langue', 'Sprache'],
  'Arranca en la bandeja, como administrador.': [
    'Starts in the tray, as administrator.',
    'Inicia na bandeja, como administrador.',
    'Démarre dans la zone de notification, en administrateur.',
    'Startet im Infobereich, als Administrator.'],
  'Una vez al día: qué pantallas y funciones usas, cuánto rato, tu Windows, tu versión de Vigia y el error si algo falla. Nunca envía tus archivos, tus carpetas, tu nombre de usuario ni el de tu PC. Si lo apagas, no se cuenta ni se guarda nada.': [
    'Once a day: which screens and features you use, for how long, your Windows, your Vigia version and the error if something fails. It never sends your files, your folders, your user name or your PC’s name. If you turn it off, nothing is counted or saved.',
    'Uma vez por dia: quais telas e funções você usa, por quanto tempo, seu Windows, sua versão do Vigia e o erro se algo falhar. Nunca envia seus arquivos, suas pastas, seu nome de usuário nem o do seu PC. Se desligar, nada é contado nem salvo.',
    'Une fois par jour : les écrans et fonctions que vous utilisez, combien de temps, votre Windows, votre version de Vigia et l’erreur si quelque chose échoue. Il n’envoie jamais vos fichiers, vos dossiers, votre nom d’utilisateur ni celui de votre PC. Si vous le désactivez, rien n’est compté ni enregistré.',
    'Einmal am Tag: welche Seiten und Funktionen du nutzt, wie lange, dein Windows, deine Vigia-Version und der Fehler, falls etwas schiefgeht. Nie deine Dateien, deine Ordner, dein Benutzername oder der Name deines PCs. Schaltest du es aus, wird nichts gezählt oder gespeichert.'],
  'Lo que sale de tu PC, palabra por palabra.': [
    'What leaves your PC, word for word.',
    'O que sai do seu PC, palavra por palavra.',
    'Ce qui sort de votre PC, mot pour mot.',
    'Was deinen PC verlässt, Wort für Wort.'],
  'Soporte': ['Support', 'Suporte', 'Assistance', 'Support'],
  'No se envía solo: lo copias tú. Tu usuario sale tapado.': [
    'It isn’t sent on its own: you copy it. Your user name is hidden.',
    'Não é enviado sozinho: você copia. Seu usuário aparece oculto.',
    'Il n’est pas envoyé tout seul : c’est vous qui le copiez. Votre nom d’utilisateur est masqué.',
    'Er wird nicht von selbst gesendet: Du kopierst ihn. Dein Benutzername ist verdeckt.'],
  'Desinstalar Vigia': ['Uninstall Vigia', 'Desinstalar o Vigia', 'Désinstaller Vigia', 'Vigia deinstallieren'],
  'Quita la app, su carpeta y sus datos.': [
    'Removes the app, its folder and its data.',
    'Remove o app, a pasta e os dados.',
    'Supprime l’app, son dossier et ses données.',
    'Entfernt die App, ihren Ordner und ihre Daten.'],
  'Quita la app y su carpeta.': [
    'Removes the app and its folder.',
    'Remove o app e a pasta.',
    'Supprime l’app et son dossier.',
    'Entfernt die App und ihren Ordner.'],
  'Desinstalar': ['Uninstall', 'Desinstalar', 'Désinstaller', 'Deinstallieren'],
  'Desinstalando…': ['Uninstalling…', 'Desinstalando…', 'Désinstallation…', 'Wird deinstalliert…'],
  '¿Desinstalar Vigia?': ['Uninstall Vigia?', 'Desinstalar o Vigia?', 'Désinstaller Vigia ?', 'Vigia deinstallieren?'],
  'Se borran la app, su carpeta, tus ajustes y las copias de seguridad. Los cambios que hizo en Windows se quedan: si quieres deshacerlos, hazlo antes en Copias de seguridad.': [
    'The app, its folder, your settings and the backups are deleted. The changes it made to Windows stay: if you want to undo them, do it first in Backups.',
    'O app, a pasta, suas configurações e os backups são apagados. As mudanças feitas no Windows continuam: se quiser desfazê-las, faça isso antes em Backups.',
    'L’app, son dossier, vos réglages et les sauvegardes sont supprimés. Les modifications faites dans Windows restent : pour les annuler, faites-le d’abord dans Sauvegardes.',
    'App, Ordner, deine Einstellungen und die Sicherungen werden gelöscht. Die Änderungen an Windows bleiben: Willst du sie rückgängig machen, tu das vorher unter Sicherungen.'],
  'Se borran la app y su carpeta. Tus ajustes y copias se quedan. Los cambios que hizo en Windows también se quedan.': [
    'The app and its folder are deleted. Your settings and backups stay. The changes it made to Windows stay too.',
    'O app e a pasta são apagados. Suas configurações e backups continuam. As mudanças feitas no Windows também.',
    'L’app et son dossier sont supprimés. Vos réglages et sauvegardes restent. Les modifications faites dans Windows aussi.',
    'App und Ordner werden gelöscht. Deine Einstellungen und Sicherungen bleiben. Die Änderungen an Windows auch.'],
  'Esta copia de Vigia no está instalada: no hay nada que desinstalar desde aquí.': [
    'This copy of Vigia is not installed: there is nothing to uninstall from here.',
    'Esta cópia do Vigia não está instalada: não há nada para desinstalar daqui.',
    'Cette copie de Vigia n’est pas installée : rien à désinstaller d’ici.',
    'Diese Vigia-Kopie ist nicht installiert: Hier gibt es nichts zu deinstallieren.'],
  'El instalador de esta versión no sabe borrar los datos. Actualiza Vigia y vuelve a intentarlo.': [
    'This version’s installer can’t delete the data. Update Vigia and try again.',
    'O instalador desta versão não sabe apagar os dados. Atualize o Vigia e tente de novo.',
    'L’installateur de cette version ne sait pas supprimer les données. Mettez Vigia à jour et réessayez.',
    'Das Installationsprogramm dieser Version kann die Daten nicht löschen. Aktualisiere Vigia und versuche es erneut.'],
  'No pude abrir el instalador de Vigia.': [
    'Couldn’t open the Vigia installer.',
    'Não consegui abrir o instalador do Vigia.',
    'Impossible d’ouvrir l’installateur de Vigia.',
    'Das Vigia-Installationsprogramm ließ sich nicht öffnen.'],
  // Novedades viejas que salían en español
  "Actualizar sin «acceso denegado»": ["Update without «access denied»", "Atualizar sem «acesso negado»", "Mettre à jour sans «accès refusé»", "Aktualisieren ohne «Zugriff verweigert»"],
  "Diagnóstico te dice por qué se cerró un juego o un programa, o por qué se apagó el PC: el driver de la gráfica, un overlay, la RAM, el disco… y qué hacer en cada caso. Lee también los informes de Fortnite y otros juegos con Unreal.": ["Diagnostics tells you why a game or program closed, or why the PC shut down: the graphics driver, an overlay, the RAM, the disk… and what to do in each case. It also reads the reports from Fortnite and other Unreal games.", "O Diagnóstico diz por que um jogo ou programa fechou, ou por que o PC desligou: o driver da placa de vídeo, um overlay, a RAM, o disco… e o que fazer em cada caso. Também lê os relatórios do Fortnite e de outros jogos com Unreal.", "Diagnostic vous dit pourquoi un jeu ou un programme s’est fermé, ou pourquoi le PC s’est éteint : le pilote graphique, un overlay, la RAM, le disque… et que faire dans chaque cas. Il lit aussi les rapports de Fortnite et d’autres jeux Unreal.", "Diagnose sagt dir, warum ein Spiel oder Programm geschlossen wurde oder warum der PC ausging: der Grafiktreiber, ein Overlay, der RAM, die Festplatte… und was jeweils zu tun ist. Sie liest auch die Berichte von Fortnite und anderen Unreal-Spielen."],
  "Configuración tiene ahora el icono de la tuerca.": ["Settings now has the nut icon.", "Configurações agora tem o ícone da porca.", "Paramètres a maintenant l’icône de l’écrou.", "Einstellungen hat jetzt das Mutter-Symbol."],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (data[es] === tr[i]) continue;
    if (data[es] && ['General', 'Idioma', 'Desinstalar', 'Desinstalando…', 'Soporte'].includes(es)) continue;   // ya traducidas en otra pantalla: se respeta
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
