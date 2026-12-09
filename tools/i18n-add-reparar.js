// Textos de «Reparar» los sensores (en lugar de «ejecuta como administrador»). Uso: node tools/i18n-add-reparar.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  'Reparar': ['Repair', 'Reparar', 'Réparer', 'Reparieren'],
  'Sin grados del procesador': ['No processor temperature', 'Sem temperatura do processador', 'Pas de température du processeur', 'Keine Prozessortemperatur'],
  'Sensores de Vigia no está funcionando.': ['Vigia Sensors is not working.', 'Os Sensores do Vigia não estão funcionando.', 'Les capteurs de Vigia ne fonctionnent pas.', 'Vigia-Sensoren funktionieren nicht.'],
  'Sensores de Vigia no está activo, así que no se ven los grados del procesador. Usa «Reparar», abajo a la izquierda.': [
    "Vigia Sensors is not running, so the processor temperature can't be shown. Use “Repair”, at the bottom left.",
    'Os Sensores do Vigia não estão ativos, então não dá para ver a temperatura do processador. Use “Reparar”, no canto inferior esquerdo.',
    "Les capteurs de Vigia ne sont pas actifs : la température du processeur n'est pas visible. Utilisez « Réparer », en bas à gauche.",
    'Vigia-Sensoren laufen nicht, daher ist die Prozessortemperatur nicht sichtbar. Wähle „Reparieren“ unten links.'],
  'Sensores de Vigia no está respondiendo. Si sigue así, usa «Reparar», abajo a la izquierda.': [
    'Vigia Sensors is not responding. If it keeps happening, use “Repair”, at the bottom left.',
    'Os Sensores do Vigia não estão respondendo. Se continuar assim, use “Reparar”, no canto inferior esquerdo.',
    'Les capteurs de Vigia ne répondent pas. Si cela continue, utilisez « Réparer », en bas à gauche.',
    'Vigia-Sensoren antworten nicht. Wenn das so bleibt, wähle „Reparieren“ unten links.'],
};
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added}`);
}
