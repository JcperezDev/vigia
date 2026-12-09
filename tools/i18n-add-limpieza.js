'use strict';
// Textos de la limpieza (animación al limpiar). node.exe tools/i18n-add-limpieza.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  'Limpiando archivos…': ['Cleaning files…', 'Limpando arquivos…', 'Nettoyage des fichiers…', 'Dateien werden bereinigt…'],
};
const es = JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, ''));
const all = new Set(Array.isArray(es) ? es : Object.keys(es));
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [k, tr] of Object.entries(T)) { if (!all.has(k)) throw Error('no está en strings.json: ' + k); data[k] = tr[i]; n++; }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
