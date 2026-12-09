#!/usr/bin/env node
// novedades.json de una versión: su título y sus cambios de changelog.json en cada idioma de la app.
// Va como archivo de la release: la Vigia que ya está instalada lo baja al ver que hay versión nueva y enseña
// Novedades en su idioma (las notas de la release van en español).
// Uso: node tools/novedades-json.js <wwwroot> <versión> <salida>
'use strict';
const fs = require('fs');
const path = require('path');

const [wwwroot, version, out] = process.argv.slice(2);
if (!wwwroot || !version || !out) { console.error('uso: novedades-json.js <wwwroot> <versión> <salida>'); process.exit(2); }

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const log = read(path.join(wwwroot, 'changelog.json'));
const e = Array.isArray(log) ? log.find((x) => x.version === version) : null;
const res = { version };
if (e) {
  res.es = { title: e.title || '', items: (e.items || []).map((i) => ({ type: i.type, text: i.text })) };
  const dir = path.join(wwwroot, 'i18n');
  for (const f of fs.readdirSync(dir)) {
    const m = /^([a-z]{2})\.json$/.exec(f);
    if (!m || m[1] === 'es') continue;
    const d = read(path.join(dir, f));
    const tr = (s) => (typeof d[s] === 'string' && d[s] ? d[s] : s);   // sin traducción: el texto español, como en la app
    res[m[1]] = { title: tr(res.es.title), items: res.es.items.map((i) => ({ type: i.type, text: tr(i.text) })) };
  }
} else {
  console.error(`aviso: ${version} no está en changelog.json; novedades.json sale sin textos`);
}
fs.writeFileSync(out, JSON.stringify(res));
console.log(`novedades.json: ${version}, ${Object.keys(res).filter((k) => k !== 'version').length} idiomas`);
