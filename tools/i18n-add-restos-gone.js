'use strict';
// Restos que el propio desinstalador borró después de la búsqueda: cuentan como limpios.
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Quitado: {0}.": ["Removed: {0}.", "Removido: {0}.", "Supprimé : {0}.", "Entfernt: {0}."],
  "Ya lo había borrado su desinstalador: {0}.": ["Its uninstaller had already deleted it: {0}.", "O desinstalador dele já tinha apagado: {0}.", "Son programme de désinstallation l’avait déjà supprimé : {0}.", "Sein Deinstallationsprogramm hatte es schon gelöscht: {0}."],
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
