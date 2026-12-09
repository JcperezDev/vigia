'use strict';
// Textos de los restos que Vigia quita sola al desinstalar un programa (sin lista que marcar).
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Carpetas a la Papelera: {0}.": ["Folders sent to the Recycle Bin: {0}.", "Pastas enviadas para a Lixeira: {0}.", "Dossiers mis à la Corbeille : {0}.", "Ordner im Papierkorb: {0}."],
  "Claves del registro borradas (con copia): {0}.": ["Registry keys deleted (with a backup): {0}.", "Chaves do registro apagadas (com cópia): {0}.", "Clés du registre supprimées (avec copie) : {0}.", "Registrierungsschlüssel gelöscht (mit Sicherung): {0}."],
  "Espacio liberado: {0}.": ["Space freed: {0}.", "Espaço liberado: {0}.", "Espace libéré : {0}.", "Freigegebener Speicher: {0}."],
  "No dejó restos.": ["It left nothing behind.", "Não deixou restos.", "Il n’a rien laissé.", "Es hat nichts zurückgelassen."],
  "Restos quitados": ["Leftovers removed", "Restos removidos", "Restes supprimés", "Reste entfernt"],
  "Se abre su desinstalador y tú confirmas en esa ventana. Al terminar, Vigia quita sola lo que deje: carpetas a la Papelera y registro con copia.": ["Its uninstaller opens and you confirm in that window. When it finishes, Vigia removes whatever it leaves by itself: folders to the Recycle Bin and the registry with a backup.", "O desinstalador dele abre e você confirma nessa janela. Ao terminar, o Vigia remove sozinho o que sobrar: pastas para a Lixeira e registro com cópia.", "Son programme de désinstallation s’ouvre et vous confirmez dans cette fenêtre. À la fin, Vigia supprime seul ce qu’il laisse : dossiers à la Corbeille et registre avec copie.", "Sein Deinstallationsprogramm öffnet sich und du bestätigst in diesem Fenster. Danach entfernt Vigia von selbst, was übrig bleibt: Ordner in den Papierkorb, Registrierung mit Sicherung."],
  "Se quedó sin tocar: {0}.": ["Left untouched: {0}.", "Ficou sem mexer: {0}.", "Laissé tel quel : {0}.", "Unberührt geblieben: {0}."],
};
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en strings.json:', es); continue; }
    if (data[es]) continue;
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data)); console.log(lang, n);
});
