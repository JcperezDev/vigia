'use strict';
// «Lo que más consume»: el hueco apagado de la x en los procesos protegidos.
// Orden: inglés, portugués, francés, alemán.   node tools/i18n-add-cerrar-x.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Windows lo necesita: esto no se cierra desde aquí": [
    "Windows needs this: it cannot be closed from here",
    "O Windows precisa disto: não se fecha daqui",
    "Windows en a besoin : impossible de le fermer d'ici",
    "Windows braucht das: von hier aus nicht schließbar"
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0, ya = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (data[es] === tr[i]) { ya++; continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));   // mismo formato que ya tienen: una sola línea
  console.log(`${lang}: ${n} nuevas, ${ya} ya estaban`);
});
