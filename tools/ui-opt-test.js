// Prueba DOM sin Windows: node tools/ui-opt-test.js <wwwroot>
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = process.argv[2];
class E {
  constructor(tag, cls, text) { this.tag = tag; this.text = text || ''; this.children = []; this.disabled = false; this.style = {}; }
  append(...xs) { this.children.push(...xs); }
  replaceChildren(...xs) { this.children = xs; }
  addEventListener(t, f) { this[t] = f; }
  get textContent() { return this.text + this.children.map(x => typeof x === 'string' ? x : x.textContent).join(' '); }
  set textContent(t) { this.text = t; this.children = []; }
}
const nodes = new Map(), $ = id => { if (!nodes.has(id)) nodes.set(id, new E('div')); return nodes.get(id); };
const sent = [];
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const section = source.slice(source.indexOf('  let optBusy = false;'), source.indexOf('  // ---------- diagnóstico'));
const ctx = { $, el: (t,c,s) => new E(t,c,s), stat: (k,v) => new E('dt','', k + ': ' + v), busyBtn: (b,on,t) => { b.disabled = on; b.textContent = t; }, send: m => sent.push(m), fmt: String, document: { querySelectorAll: () => [] } };
vm.createContext(ctx); vm.runInContext(section + '\nthis.render = renderOpt;', ctx);
let fails = 0, count = 0;
const check = (ok, msg) => { count++; console.log((ok ? 'OK ' : 'FAIL ') + msg); if (!ok) fails++; };
const vol = { letter:'D:',label:'Datos',media:'HDD',action:'Desfragmentar',fragmented:null,freeGb:30,totalGb:100 };
const emit = v => ctx.render({volumes:[v],scheduled:true,trim:null});
emit(vol); check($('vols').textContent.includes('Sin analizar'), 'HDD no solicitado');
emit({...vol, analysisError:'Windows no permitió el análisis.'}); check($('vols').textContent.includes('Windows no permitió el análisis.') && !$('vols').textContent.includes('Sin analizar'), 'error no se confunde con no pulsado');
check($('o-analyze').textContent === 'Analizar', 'botón solo Analizar');
emit({...vol,fragmented:12}); check($('vols').textContent.includes('12 %'), 'HDD resultado');
emit({...vol,media:'SSD',analysisError:'error'}); check($('vols').textContent.includes('TRIM: N/D') && !$('vols').textContent.includes('Fragmentación'), 'SSD sin cifra inventada');
$('o-analyze').click(); check(sent.at(-1).cmd === 'optStatus' && sent.at(-1).analyze === true, 'clic solo solicita análisis');
emit(vol); check($('o-analyze').disabled && $('o-analyze').textContent === 'Analizando…', 'respuesta antigua no termina análisis');
ctx.render({volumes:[{...vol, analysisError:'Windows no permitió el análisis.'}],scheduled:true,analysisRequested:true});
check(!$('o-analyze').disabled && $('vols').textContent.includes('Windows no permitió'), 'respuesta de análisis termina espera con motivo');
emit({...vol,media:'Desconocido'}); check(!$('vols').textContent.includes('Fragmentación') && !$('vols').textContent.includes('TRIM'), 'medio desconocido sin cifra');
console.log(`${count - fails} OK, ${fails} FAIL`); process.exitCode = fails ? 1 : 0;
