'use strict';
// Protección del sistema: Vigia la activa sola antes de instalar un driver. Orden: inglés, portugués, francés, alemán.
// node.exe tools/i18n-add-proteccion.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "La protección del sistema está apagada en C: por una directiva de este equipo (trabajo o escuela). Vigia no la cambia.": [
    "System protection is off on C: because of a policy on this PC (work or school). Vigia doesn't change it.",
    "A proteção do sistema está desativada em C: por uma política deste computador (trabalho ou escola). O Vigia não a altera.",
    "La protection du système est désactivée sur C: par une stratégie de ce PC (travail ou école). Vigia ne la modifie pas.",
    "Der Computerschutz ist auf C: durch eine Richtlinie dieses PCs (Arbeit oder Schule) ausgeschaltet. Vigia ändert ihn nicht."
  ],
  "Protección del sistema activada en C: y punto de restauración creado.": [
    "System protection turned on for C: and restore point created.",
    "Proteção do sistema ativada em C: e ponto de restauração criado.",
    "Protection du système activée sur C: et point de restauration créé.",
    "Computerschutz auf C: aktiviert und Wiederherstellungspunkt erstellt."
  ],
};
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const f = path.join(dir, lang + '.json');
  const raw = fs.readFileSync(f, 'utf8');
  const d = JSON.parse(raw.replace(/^\uFEFF/, ''));
  for (const [k, v] of Object.entries(T)) d[k] = v[i];
  fs.writeFileSync(f, JSON.stringify(d));   // mismo formato que los demás i18n-add (una línea)
  console.log(lang, Object.keys(T).length);
});
