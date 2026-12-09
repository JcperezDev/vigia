'use strict';
// Al desinstalar, lo de todo el equipo lo quita el ayudante con permisos; si dices que no, se dice. Y el estado de las apps
// de Windows que ahora lee Vigia sin PowerShell. Orden: inglés, portugués, francés, alemán. Solo añade claves que falten.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Lo de todo el equipo se quedó: hace falta tu permiso de administrador.": ["The PC-wide items stayed: your administrator permission is needed.", "O que é de todo o computador ficou: é preciso a sua permissão de administrador.", "Ce qui concerne tout l’ordinateur est resté : votre autorisation d’administrateur est nécessaire.", "Was den ganzen Computer betrifft, ist geblieben: Ihre Administratorberechtigung ist nötig."],
  "Windows dice que la quitó, pero sigue instalada.": ["Windows says it removed it, but it is still installed.", "O Windows diz que a removeu, mas continua instalada.", "Windows dit l’avoir supprimée, mais elle est toujours installée.", "Windows sagt, sie sei entfernt, aber sie ist noch installiert."],
  "Windows no dejó preparar la limpieza (0x{0}).": ["Windows did not allow the cleanup to start (0x{0}).", "O Windows não deixou preparar a limpeza (0x{0}).", "Windows n’a pas permis de préparer le nettoyage (0x{0}).", "Windows hat die Bereinigung nicht vorbereiten lassen (0x{0})."],
  "Windows no pudo limpiar (0x{0}).": ["Windows could not clean up (0x{0}).", "O Windows não conseguiu limpar (0x{0}).", "Windows n’a pas pu nettoyer (0x{0}).", "Windows konnte nicht bereinigen (0x{0})."],
  "Windows no respondió a tiempo.": ["Windows did not respond in time.", "O Windows não respondeu a tempo.", "Windows n’a pas répondu à temps.", "Windows hat nicht rechtzeitig geantwortet."],
  "Windows no tiene el limpiador de Optimización de distribución.": ["Windows does not have the Delivery Optimization cleaner.", "O Windows não tem o limpador de Otimização de Entrega.", "Windows n’a pas le nettoyeur de l’Optimisation de la distribution.", "Windows hat keine Bereinigung für die Übermittlungsoptimierung."],
  "Sigue aprovisionada.": ["Still provisioned.", "Continua provisionada.", "Toujours provisionnée.", "Weiterhin bereitgestellt."],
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
