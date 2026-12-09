'use strict';
// Novedades 0.21.25. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-0.21.25.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Texto de licencia más corto": [
    "Shorter license text",
    "Texto de licença mais curto",
    "Texte de licence plus court",
    "Kürzerer Lizenztext"
  ],
  "Antes de empezar: la licencia se resume en una frase.": [
    "Before you start: the license is summed up in one sentence.",
    "Antes de começar: a licença é resumida em uma frase.",
    "Avant de commencer : la licence tient en une phrase.",
    "Bevor es losgeht: Die Lizenz steht jetzt in einem Satz."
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
