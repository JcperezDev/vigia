// Cambio de licencia a GPL-3.0: texto de «Antes de empezar» (en/pt/fr/de). Uso: node tools/i18n-add-licencia-gpl.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'app', 'Vigia', 'wwwroot', 'i18n');
const T = {
  "Es software libre con licencia GPL-3.0: puedes usarla, copiarla y modificarla. Se entrega tal cual, sin garantía.": ["It's free software under the GPL-3.0 license: you can use, copy and modify it. It's provided as is, without warranty.", "É software livre com licença GPL-3.0: você pode usar, copiar e modificar. É entregue como está, sem garantia.", "C'est un logiciel libre sous licence GPL-3.0 : vous pouvez l'utiliser, le copier et le modifier. Il est fourni tel quel, sans garantie.", "Es ist freie Software unter der GPL-3.0-Lizenz: Du darfst es nutzen, kopieren und verändern. Es wird ohne Gewähr bereitgestellt, so wie es ist."],
};
// Frases que ya no salen en pantalla: se quitan para que no queden traducciones huérfanas.
const GONE = [
  "Se usa con la licencia PolyForm Noncommercial 1.0.0: puedes usarla, copiarla y modificarla sin fines comerciales. Se entrega tal cual, sin garantía.",
];
const known = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'strings.json'), 'utf8').replace(/^\ufeff/, '')));
const langs = ['en', 'pt', 'fr', 'de'];
for (const [i, lang] of langs.entries()) {
  const f = path.join(dir, `${lang}.json`);
  const raw = fs.readFileSync(f, 'utf8');
  const bom = raw.charCodeAt(0) === 0xfeff;
  const d = JSON.parse(bom ? raw.slice(1) : raw);
  let added = 0, removed = 0;
  for (const [es, tr] of Object.entries(T)) {
    if (tr.length !== 4) throw new Error(`faltan idiomas: ${es}`);
    if (!known.has(es)) { console.log(`aviso: no está en strings.json, la salto: ${es}`); continue; }
    if (!(es in d)) { d[es] = tr[i]; added++; }
  }
  for (const es of GONE) if (!known.has(es) && es in d) { delete d[es]; removed++; }
  fs.writeFileSync(f, (bom ? '\ufeff' : '') + JSON.stringify(d));
  console.log(`${lang}: +${added} -${removed}`);
}
