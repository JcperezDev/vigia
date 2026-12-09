'use strict';
// Tareas del Programador que apuntan a un programa que ya no existe: quitarlas desde Inicio.
// Orden: inglés, portugués, francés, alemán.   node tools/i18n-add-tarea-huerfana.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "El programa ya no está en el PC: esta tarea no arranca nada. Quitarla no borra nada tuyo.": [
    "The program is gone from this PC: this task starts nothing. Removing it deletes nothing of yours.",
    "O programa já não está no PC: esta tarefa não arranca nada. Removê-la não apaga nada seu.",
    "Le programme n'est plus sur ce PC : cette tâche ne lance rien. La retirer ne supprime rien à vous.",
    "Das Programm ist nicht mehr auf dem PC: diese Aufgabe startet nichts. Das Entfernen löscht nichts von dir."
  ],
  "Esa app ya no está en el PC. Windows limpia esto solo cuando la desinstalas.": [
    "That app is gone from this PC. Windows cleans this up by itself when you uninstall it.",
    "Essa app já não está no PC. O Windows limpa isto sozinho quando a desinstalas.",
    "Cette application n'est plus sur ce PC. Windows nettoie cela tout seul à la désinstallation.",
    "Diese App ist nicht mehr auf dem PC. Windows räumt das beim Deinstallieren selbst auf."
  ],
  "Quitar tarea del inicio: {0}": [
    "Remove startup task: {0}",
    "Remover tarefa do arranque: {0}",
    "Retirer la tâche du démarrage : {0}",
    "Autostart-Aufgabe entfernen: {0}"
  ],
  "Windows no me dejó borrar esa tarea.": [
    "Windows would not let me delete that task.",
    "O Windows não me deixou apagar essa tarefa.",
    "Windows ne m'a pas laissé supprimer cette tâche.",
    "Windows hat mich diese Aufgabe nicht löschen lassen."
  ],
  "la tarea guardada no trae su XML": [
    "the saved task has no XML",
    "a tarefa guardada não traz o seu XML",
    "la tâche enregistrée n'a pas son XML",
    "die gespeicherte Aufgabe hat kein XML"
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
