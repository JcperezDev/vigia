'use strict';
// Apps de la Microsoft Store en la pantalla de Inicio de Windows (Spotify, WhatsApp…).
// Orden: inglés, portugués, francés, alemán.   node tools/i18n-add-store.js
// «Microsoft Store» es un nombre propio: no se traduce, va a same.json, que es la lista de textos
// que a propósito se quedan igual en los cinco idiomas.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "App de la Microsoft Store": [
    "Microsoft Store app",
    "App da Microsoft Store",
    "Application du Microsoft Store",
    "App aus dem Microsoft Store"
  ],
  "Esa app de la Store ya no tiene arranque.": [
    "That Store app no longer has a startup entry.",
    "Essa app da Store já não tem arranque.",
    "Cette application du Store n'a plus de démarrage.",
    "Diese Store-App hat keinen Autostart mehr."
  ],
  "Es una app de la Microsoft Store: eso lo limpia Windows al desinstalarla, VigiaPC no lo toca.": [
    "It is a Microsoft Store app: Windows cleans that up when you uninstall it, VigiaPC does not touch it.",
    "É uma app da Microsoft Store: isso o Windows limpa ao desinstalá-la, o VigiaPC não mexe.",
    "C'est une application du Microsoft Store : Windows s'en occupe à la désinstallation, VigiaPC n'y touche pas.",
    "Das ist eine App aus dem Microsoft Store: das räumt Windows beim Deinstallieren auf, VigiaPC fasst es nicht an."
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

// nombres propios: igual en todos los idiomas. same.json va con un espacio de sangría y CRLF,
// así que se escribe tal cual para no reescribir el archivo entero por el formato.
const sameFile = path.join(dir, 'same.json');
const same = JSON.parse(fs.readFileSync(sameFile, 'utf8').replace(/^\ufeff/, ''));
let add = 0;
// «State» es el nombre del valor del registro que usa Windows, no un texto para la gente:
// el extractor lo saca del C# y aquí se marca para que no se traduzca.
for (const k of ['Microsoft Store', 'State']) if (!same.includes(k)) { same.push(k); add++; }
same.sort();
fs.writeFileSync(sameFile, JSON.stringify(same, null, 1).replace(/\n/g, '\r\n') + '\r\n');
console.log(`same.json: ${add} nombres propios añadidos, ${same.length} en total`);
