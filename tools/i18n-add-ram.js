// Equipo → Memoria: fabricante desde el SPD (en/pt/fr/de). Uso: node tools/i18n-add-ram.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
 "Chips": [
  "Chips",
  "Chips",
  "Puces",
  "Chips"
 ],
 "«Equipo» → Memoria: el fabricante de la RAM ya no sale «N/D» cuando Windows no lo sabe: Sensores de Vigia lo lee del propio módulo, junto con la marca de los chips. Y menos texto en Memoria y SPD.": [
  "\"System\" → Memory: the RAM maker no longer shows \"N/D\" when Windows doesn't know it: Vigia's sensor service reads it from the module itself, along with the chip brand. And less text in Memory and SPD.",
  "«Computador» → Memória: o fabricante da RAM não aparece mais «N/D» quando o Windows não sabe: o serviço de sensores do Vigia lê do próprio módulo, junto com a marca dos chips. E menos texto em Memória e SPD.",
  "« Ordinateur » → Mémoire : le fabricant de la RAM n'affiche plus « N/D » quand Windows ne le connaît pas : le service de capteurs de Vigia le lit sur le module lui-même, avec la marque des puces. Et moins de texte dans Mémoire et SPD.",
  "„System“ → Arbeitsspeicher: Der RAM-Hersteller steht nicht mehr auf „N/D“, wenn Windows ihn nicht kennt: Der Sensordienst von Vigia liest ihn direkt vom Modul, zusammen mit der Chip-Marke. Und weniger Text bei Arbeitsspeicher und SPD."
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
