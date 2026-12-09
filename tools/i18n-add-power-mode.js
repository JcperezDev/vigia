'use strict';
// Plan de energía: el modo «Máximo rendimiento» de Windows 11 cuenta como puesto. Orden: inglés, portugués, francés, alemán.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Usas «{plan}» con el modo de energía «Máximo rendimiento» de Windows.": ["You use «{plan}» with the Windows «Best performance» power mode.", "Você usa «{plan}» com o modo de energia «Melhor desempenho» do Windows.", "Vous utilisez « {plan} » avec le mode d’alimentation « Performances optimales » de Windows.", "Du nutzt «{plan}» mit dem Windows-Energiemodus «Beste Leistung»."],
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
