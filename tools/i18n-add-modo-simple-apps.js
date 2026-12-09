'use strict';
// Modo simple: por qué solo salen algunas apps. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-modo-simple-apps.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Solo salen las que Vigia sabe quitar sin riesgo y tienes instaladas. Todo lo demás está en": [
    "Only the ones you have installed and Vigia knows how to remove safely show up here. Everything else is in",
    "Só aparecem as que você tem instaladas e que o Vigia sabe remover sem risco. Todo o resto está em",
    "Seules celles que tu as installées et que Vigia sait retirer sans risque apparaissent ici. Tout le reste est dans",
    "Hier erscheinen nur die installierten Apps, die Vigia gefahrlos entfernen kann. Alles andere findest du unter"
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
  for (const [k, v] of Object.entries(T)) d[k] = v[i];
  fs.writeFileSync(f, JSON.stringify(d));   // mismo formato que los demás i18n-add (una línea)
  console.log(lang, Object.keys(T).length);
});
