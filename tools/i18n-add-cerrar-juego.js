'use strict';
// Texto nuevo de «Lo que más consume»: el aviso al cerrar un juego.
// Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-cerrar-juego.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "\u00bfCerrar el juego? Pulsa otra vez": [
    "Close the game? Click again",
    "Fechar o jogo? Clique de novo",
    "Fermer le jeu\u00a0? Cliquez encore",
    "Spiel schlie\u00dfen? Noch mal klicken",
  ],
};
const langs = ['en', 'pt', 'fr', 'de'];
let total = 0;
langs.forEach((lang, i) => {
  const file = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(file, 'utf8');
  const d = JSON.parse(raw);
  let nuevas = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (d[es] === undefined) { d[es] = tr[i]; nuevas++; }
    else if (d[es] !== tr[i]) { console.error(`${lang}: «${es}» ya estaba con otro valor: «${d[es]}»`); process.exitCode = 1; }
  }
  const salida = JSON.stringify(Object.fromEntries(Object.keys(d).sort().map((k) => [k, d[k]])));
  fs.writeFileSync(file, salida, 'utf8');
  console.log(`${lang}: ${nuevas} nuevas, ${Object.keys(d).length} en total`);
  total += nuevas;
});
console.log(`total añadidas: ${total}`);
