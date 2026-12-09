// Regresiones de errores y fechas de la interfaz, sin navegador ni cambios en Windows.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/Vigia/wwwroot/app.js'), 'utf8');
function button(textContent, view) {
  const classes = new Set();
  return { textContent, view, disabled: false, classList: {
    toggle(c, on) { if (on) classes.add(c); else classes.delete(c); },
    contains(c) { return classes.has(c); },
  } };
}
const bios = button('Reiniciar y entrar a la BIOS', 'bios');
const scan = button('Analizar', 'health');
const buttons = [bios, scan];
const busy = (view) => buttons.filter((b) => b.classList.contains('busy') && (!view || b.view === view));
const elements = {
  'view-bios': { querySelectorAll: () => busy('bios') },
  'bi-result': button(''), notes: { hidden: true },
};
let receive;
const scans = new Map([['health', {}]]);
const ctx = vm.createContext({
  document: { querySelectorAll: () => busy() },
  $: (id) => elements[id], host: { addEventListener: (_, fn) => { receive = fn; } },
  scans, scanStop: (view) => scans.delete(view), SCAN_END: {},
  changed() {}, afterApply() {}, secBusy: true, mitBusy: true,
  // el manejador de «error» también limpia Drivers y Red (desde afae777): aquí solo se cuentan las llamadas
  drvErrors: 0, drvError() { ctx.drvErrors++; }, netAll: true, netRenders: 0, renderNetRun() { ctx.netRenders++; },
});
const helpers = source.slice(source.indexOf('  const busyLabels'), source.indexOf("  $('h-scan').addEventListener"));
const handler = source.slice(source.indexOf('  const DONE ='), source.lastIndexOf('\n  resize();'));
vm.runInContext(helpers + handler, ctx);
ctx.bios = bios; ctx.scan = scan;
vm.runInContext("busyBtn(bios, true, 'Reiniciando…'); busyBtn(scan, true, 'Escaneando…');", ctx);
receive({ data: { type: 'biosDone', payload: { ok: false, message: 'No se pudo reiniciar.' } } });
assert.equal(bios.disabled, false);
assert.equal(bios.textContent, 'Reiniciar y entrar a la BIOS');
assert.equal(scan.disabled, true);
assert.equal(elements['bi-result'].textContent, 'No se pudo reiniciar.');
receive({ data: { type: 'error', payload: 'Fallo de lectura' } });
assert.equal(scan.disabled, false);
assert.equal(scan.textContent, 'Analizar');
assert.equal(scans.size, 0);
assert.equal(ctx.secBusy || ctx.mitBusy, false);
assert.equal(elements.notes.hidden, false);
assert.equal(ctx.drvErrors, 1);
assert.equal(ctx.netAll, false);   // una medición de red en curso termina con el error
assert.equal(ctx.netRenders, 1);
// Una segunda espera conserva el texto original y una respuesta normal lo actualiza.
vm.runInContext("busyBtn(scan, true, 'Leyendo…'); busyBtn(scan, true, 'Esperando…'); releaseBusy();", ctx);
assert.equal(scan.textContent, 'Analizar');
vm.runInContext("busyBtn(scan, true, 'Leyendo…'); busyBtn(scan, false, 'Leer otra vez'); releaseBusy();", ctx);
assert.equal(scan.textContent, 'Leer otra vez');
const dateExpr = source.match(/new Date\([^\n]+?\)\.toLocaleDateString/gs)?.find((s) => s.includes('f.date'));
assert.ok(dateExpr);
const oldTZ = process.env.TZ;
try {
  for (const tz of ['America/Santo_Domingo', 'America/Los_Angeles', 'Asia/Tokyo']) {
    process.env.TZ = tz;
    const d = vm.runInNewContext(dateExpr.replace('.toLocaleDateString', ''), { f: { date: '2026-11-01' } });
    assert.equal(d.getDate(), 1, tz);
    assert.equal(d.getMonth(), 10, tz);
  }
} finally { if (oldTZ === undefined) delete process.env.TZ; else process.env.TZ = oldTZ; }
console.log('OK: recuperación tras error, botones de BIOS y fecha sin desplazamiento de día.');
