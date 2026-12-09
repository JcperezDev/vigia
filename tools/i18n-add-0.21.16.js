'use strict';
// Novedades 0.21.16 (BitLocker sin su controlador). node.exe tools/i18n-add-0.21.16.js < /dev/null
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../app/Vigia/wwwroot/i18n');
const T = {
  "BitLocker en Windows sin BitLocker": [
    "BitLocker on Windows without BitLocker",
    "BitLocker em Windows sem BitLocker",
    "BitLocker sur un Windows sans BitLocker",
    "BitLocker unter Windows ohne BitLocker"],
  "BIOS: en los Windows que no traen BitLocker (les falta su controlador), ya no sale «No se pudo comprobar BitLocker en C:»: C: sale como apagado, porque así no puede estar cifrado.": [
    "BIOS: on Windows installs that don’t include BitLocker (its driver is missing), “Could not check BitLocker on C:” no longer appears: C: shows as off, because it can’t be encrypted that way.",
    "BIOS: nos Windows que não trazem BitLocker (falta o driver dele), já não aparece «Não foi possível verificar o BitLocker em C:»: C: aparece como desligado, porque assim não pode estar criptografado.",
    "BIOS : sur les Windows qui n’incluent pas BitLocker (son pilote est absent), « Impossible de vérifier BitLocker sur C: » ne s’affiche plus : C: apparaît comme désactivé, car il ne peut pas être chiffré dans ce cas.",
    "BIOS: Bei Windows-Installationen ohne BitLocker (sein Treiber fehlt) erscheint „BitLocker auf C: konnte nicht geprüft werden“ nicht mehr: C: wird als aus angezeigt, weil es so nicht verschlüsselt sein kann."]
};
const known = new Set();
for (const v of JSON.parse(fs.readFileSync(path.join(dir, '../changelog.json'), 'utf8').replace(/^\ufeff/, ''))) { known.add(v.title); for (const it of v.items || []) known.add(it.text); }
['en', 'pt', 'fr', 'de'].forEach((lang, i) => {
  const file = path.join(dir, lang + '.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  let n = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw Error(es);
    if (!known.has(es)) { console.log('no está en changelog.json, se salta: ' + es.slice(0, 60)); continue; }
    data[es] = tr[i]; n++;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  console.log(lang, n);
});
