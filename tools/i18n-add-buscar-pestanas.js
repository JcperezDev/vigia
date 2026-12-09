'use strict';
// Buscar en Apps de Windows encuentra lo que está en la otra pestaña (Spotify es app de la Store y
// la gente lo buscaba en Programas).  Orden: inglés, portugués, francés, alemán.
//   node tools/i18n-add-buscar-pestanas.js
// «pestaña» se dice como ya se dice en cada idioma del repo: tab / aba / onglet / Tab.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Aquí no hay nada con eso, pero en la otra pestaña sí.": [
    "Nothing here matches that, but the other tab does.",
    "Aqui não há nada com isso, mas na outra aba sim.",
    "Rien ici ne correspond, mais l'autre onglet, oui.",
    "Hier passt dazu nichts, aber im anderen Tab schon."
  ],
  "Hay más que coinciden en la otra pestaña.": [
    "There are more matches in the other tab.",
    "Há mais coincidências na outra aba.",
    "Il y a d'autres résultats dans l'autre onglet.",
    "Im anderen Tab gibt es weitere Treffer."
  ],
  "Ver en {0} ({1})": [
    "See in {0} ({1})",
    "Ver em {0} ({1})",
    "Voir dans {0} ({1})",
    "In {0} ansehen ({1})"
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
