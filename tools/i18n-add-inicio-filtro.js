'use strict';
// Pantalla «Inicio de Windows»: buscador por nombre y restos de programas que ya no están.
// Orden: inglés, portugués, francés, alemán.   node.exe tools/i18n-add-inicio-filtro.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "Buscar por nombre": [
    "Search by name",
    "Buscar pelo nome",
    "Rechercher par nom",
    "Nach Namen suchen"
  ],
  "Nada coincide con lo que buscas.": [
    "Nothing matches what you are looking for.",
    "Nada corresponde ao que você procura.",
    "Rien ne correspond à votre recherche.",
    "Nichts passt zu deiner Suche."
  ],
  "Nada arranca con Windows.": [
    "Nothing starts with Windows.",
    "Nada inicia com o Windows.",
    "Rien ne démarre avec Windows.",
    "Nichts startet mit Windows."
  ],
  "Ya no está": [
    "Gone",
    "Já não está",
    "Disparu",
    "Nicht mehr da"
  ],
  "El programa ya no está en el PC: solo queda esta entrada. Quitarla no borra nada tuyo.": [
    "The program is no longer on the PC: only this entry is left. Removing it deletes nothing of yours.",
    "O programa já não está no PC: só sobrou esta entrada. Tirá-la não apaga nada seu.",
    "Le programme n'est plus sur le PC : il ne reste que cette entrée. La retirer n'efface rien à vous.",
    "Das Programm ist nicht mehr auf dem PC: nur dieser Eintrag ist übrig. Ihn zu entfernen löscht nichts von dir."
  ],
  "El programa ya no está en el PC. Esta tarea no hace nada; puedes apagarla.": [
    "The program is no longer on the PC. This task does nothing; you can turn it off.",
    "O programa já não está no PC. Esta tarefa não faz nada; você pode desligá-la.",
    "Le programme n'est plus sur le PC. Cette tâche ne fait rien ; vous pouvez la désactiver.",
    "Das Programm ist nicht mehr auf dem PC. Diese Aufgabe tut nichts; du kannst sie ausschalten."
  ]
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw.replace(/^\ufeff/, ''));
  let n = 0, ya = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (data[es] === tr[i]) { ya++; continue; }
    data[es] = tr[i]; n++;
  }
  // se respeta el formato del archivo tal como está (una sola línea, sin BOM)
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(`${lang}: ${n} nuevas, ${ya} ya estaban`);
});
