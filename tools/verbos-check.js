// Comprueba que todo modo de consola de Program.cs esté en ConsoleVerbs.
// Uso: node tools/verbos-check.js
// Por qué: Main() solo convierte un error de escritura en «rc 2 con mensaje» para los verbos de esa
// lista. Un verbo que falte muere con excepción no controlada y deja un «error de aplicación» en el
// Visor de eventos de Windows (pasó con --speed el 2026-12-02: ruta con espacio sin comillas).
const fs = require('fs');
const path = require('path');

const archivo = path.join(__dirname, '..', 'app', 'Vigia', 'Program.cs');
const src = fs.readFileSync(archivo, 'utf8');

const lista = src.match(/ConsoleVerbs = \[([\s\S]*?)\];/);
if (!lista) { console.error('No encontré ConsoleVerbs en Program.cs'); process.exit(1); }

const enLista = new Set([...lista[1].matchAll(/"(--[a-z0-9-]+)"/g)].map(m => m[1]));
const implementados = new Set([...src.matchAll(/args\[0\]\s*==\s*"(--[a-z0-9-]+)"/g)].map(m => m[1]));

const faltan = [...implementados].filter(v => !enLista.has(v)).sort();

console.log(`verbos en la lista: ${enLista.size} · implementados: ${implementados.size}`);
if (faltan.length) {
  console.error('\nEstos modos de consola NO están en ConsoleVerbs:');
  for (const v of faltan) console.error('   ' + v);
  console.error('\nAñádelos a la lista de Program.cs o un fallo de escritura tumbará el proceso.');
  process.exit(1);
}
console.log('0 errores: todos los modos de consola están en la lista.');
