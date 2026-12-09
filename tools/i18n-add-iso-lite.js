'use strict';
// «Windows sin relleno» sin ISO: baja la oficial primero y sigue sola.
// Orden: inglés, portugués, francés, alemán. Solo añade claves que falten: las que ya tienen traducción no se tocan.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Si aún no tienes la oficial, Vigia la baja primero de Microsoft y sigue sola.": ["If you don't have the official one yet, Vigia downloads it from Microsoft first and carries on by itself.", "Se você ainda não tem a oficial, o Vigia baixa primeiro da Microsoft e continua sozinho.", "Si vous n’avez pas encore l’officielle, Vigia la télécharge d’abord chez Microsoft et continue tout seul.", "Wenn du die offizielle noch nicht hast, lädt Vigia sie zuerst von Microsoft herunter und macht allein weiter."],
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
