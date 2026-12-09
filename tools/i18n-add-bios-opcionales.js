'use strict';
// BIOS › «Dejarla al máximo»: los opcionales van aparte con su porqué. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-bios-opcionales.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "No hacen falta y pueden restar estabilidad o rendimiento. Pruébalos de uno en uno y mide antes y después.": [
    "You don’t need them, and they can cost stability or performance. Try them one at a time and measure before and after.",
    "Não são necessários e podem tirar estabilidade ou desempenho. Teste um de cada vez e meça antes e depois.",
    "Ils ne sont pas nécessaires et peuvent coûter en stabilité ou en performances. Essayez-les un par un et mesurez avant et après.",
    "Sie sind nicht nötig und können Stabilität oder Leistung kosten. Probiere sie einzeln aus und miss vorher und nachher."
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
