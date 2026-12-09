'use strict';
// BIOS sin ruido: textos de los dos plegados nuevos (comprobaciones que están bien y explorador de
// ajustes de una placa que no deja escribir). Orden: inglés, portugués, francés, alemán.
// {0} es el número que pone la interfaz; el patrón lo respeta i18n.js.
// node.exe tools/i18n-add-bios-ruido.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "{0} comprobaciones están bien": [
    "{0} checks are fine",
    "{0} verificações estão bem",
    "{0} vérifications sont bonnes",
    "{0} Prüfungen sind in Ordnung"
  ],
  "1 comprobación está bien": [
    "1 check is fine",
    "1 verificação está bem",
    "1 vérification est bonne",
    "1 Prüfung ist in Ordnung"
  ],
  "Ver los {0} ajustes que leí de tu BIOS": [
    "See the {0} settings I read from your BIOS",
    "Ver os {0} ajustes que eu li da sua BIOS",
    "Voir les {0} réglages que j'ai lus dans votre BIOS",
    "Die {0} Einstellungen ansehen, die ich aus deinem BIOS gelesen habe"
  ],
  "Ver el ajuste que leí de tu BIOS": [
    "See the setting I read from your BIOS",
    "Ver o ajuste que eu li da sua BIOS",
    "Voir le réglage que j'ai lu dans votre BIOS",
    "Die Einstellung ansehen, die ich aus deinem BIOS gelesen habe"
  ],
  "solo lectura · se cambian dentro de la BIOS": [
    "read-only · they are changed inside the BIOS",
    "somente leitura · mudam-se dentro da BIOS",
    "lecture seule · ils se changent dans le BIOS",
    "nur lesen · sie werden im BIOS geändert"
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    const placeholders = (s) => (s.match(/\{0\}/g) || []).length;
    if (placeholders(es) !== placeholders(tr[i])) throw Error('faltan o sobran {0} en ' + lang + ': ' + tr[i]);
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
