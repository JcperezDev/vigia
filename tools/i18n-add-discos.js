// Discos: escrito del HDD, TRIM en SSD (en/pt/fr/de). Uso: node tools/i18n-add-discos.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Activado": [
  "On",
  "Ativado",
  "Activé",
  "Aktiviert"
 ],
 "Apagado en Windows": [
  "Off in Windows",
  "Desligado no Windows",
  "Désactivé dans Windows",
  "In Windows aus"
 ],
 "Discos: el disco mecánico enseña cuánto lleva escrito (del propio disco) y ya no sale «No aplica» en vida ni reserva. En «Optimizar unidades», cada SSD dice si TRIM está activado, y fuera los textos de la tarea semanal.": [
  "Disks: the hard drive shows how much it has written (read from the drive itself), and \"N/A\" no longer shows for life or spare. In \"Optimize drives\", each SSD says whether TRIM is on, and the weekly-task texts are gone.",
  "Discos: o disco mecânico mostra quanto já gravou (lido do próprio disco) e não aparece mais «Não se aplica» em vida nem reserva. Em «Otimizar unidades», cada SSD diz se o TRIM está ativado, e saíram os textos da tarefa semanal.",
  "Disques : le disque dur affiche combien il a écrit (lu sur le disque lui-même), et « Sans objet » n'apparaît plus pour la durée de vie ni la réserve. Dans « Optimiser les lecteurs », chaque SSD indique si TRIM est activé, et les textes de la tâche hebdomadaire ont disparu.",
  "Laufwerke: Die Festplatte zeigt, wie viel sie geschrieben hat (direkt von der Platte gelesen), und bei Lebensdauer und Reserve steht kein „Nicht zutreffend“ mehr. Unter „Laufwerke optimieren“ zeigt jede SSD, ob TRIM aktiv ist, und die Texte zur Wochenaufgabe sind weg."
 ]
};
const SAME = [];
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
// textos iguales en todos los idiomas (nombres y patrones)
{
  const f = path.join(dir, 'same.json');
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const crlf = raw.includes('\r\n');
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  const add = SAME.filter((s) => !d.includes(s));
  d.push(...add);
  let out = JSON.stringify(d, null, 1);
  if (crlf) out = out.replace(/\n/g, '\r\n');
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + out + (raw.endsWith('\n') ? (crlf ? '\r\n' : '\n') : ''));
  console.log(`same: +${add.length}`);
}
