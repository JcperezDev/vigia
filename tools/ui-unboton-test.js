// Pruebas de la petición «un botón» (0.21.13): falla si alguno de estos arreglos desaparece.
// node.exe tools/ui-unboton-test.js < /dev/null
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'app', 'Vigia');
const js = fs.readFileSync(path.join(root, 'wwwroot', 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'wwwroot', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'wwwroot', 'app.css'), 'utf8');
const tweaks = fs.readFileSync(path.join(root, 'Tweaks.cs'), 'utf8');
const sug = fs.readFileSync(path.join(root, 'Suggestions.cs'), 'utf8');
const admin = fs.readFileSync(path.join(root, 'AdminOps.cs'), 'utf8');
const prog = fs.readFileSync(path.join(root, 'Program.cs'), 'utf8');
const upd = fs.readFileSync(path.join(root, 'Updates.cs'), 'utf8');
let fail = 0;
const ok = (c, what) => { console.log(`${c ? 'OK  ' : 'FAIL'} ${what}`); if (!c) fail++; };

// Ajustes: el botón de elegir ya no repite «Seleccionar para lote» en cada fila
ok(!js.includes("'Seleccionar para lote'") && !js.includes("'En lote'"), 'Ajustes: sin el texto «Seleccionar para lote» en las filas');
ok(/const pick = el\('button', 'tw-pick'\)/.test(js) && js.includes("pick.setAttribute('aria-label', pick.title)"), 'Ajustes: elegir es un botón pequeño con etiqueta accesible');
ok(/\.tw-pick\s*\{[^}]*border-radius:\s*50%/.test(css) && css.includes('.tw-pick[aria-pressed="true"] .tw-pick-on { display: block; }') && js.includes('tw-pick-add'), 'Ajustes: círculo con ＋ / ✓');

// Ajustes: un botón para la mejor configuración, con lista antes
ok(html.includes('id="tw-all" disabled>Aplicar la mejor configuración<'), 'Ajustes: botón «Aplicar la mejor configuración»');
const best = (js.match(/const twBest = new Set\(\[([^\]]*)\]\)/) || [])[1] || '';
const bestCs = (tweaks.match(/BestVisible = \[([^\]]*)\]/) || [])[1] || '';
ok(best.includes("'taskbar-icons'") && best.replace(/'/g, '"').replace(/\s/g, '') === bestCs.replace(/\s/g, ''), 'Ajustes: la lista de aspecto es la misma en la interfaz y en C# (incluye la barra con solo iconos)');
ok(!best.includes('taskbar-nogroup'), 'Ajustes: el contrario (barra con nombres) no entra');
// Barra translúcida (0.21.14): entra en la mejor configuración; «Quitar la transparencia» nunca; los opuestos no van juntos
ok(best.includes("'taskbar-translucent'"), 'Ajustes: la mejor configuración incluye la barra translúcida');
ok(/const twAll = [\s\S]{0,260}'transparency-off'\]\.includes\(t\.id\)/.test(js) && /or "transparency-off"\)\);/.test(tweaks), 'Ajustes: «Quitar la transparencia» fuera del botón (interfaz y C#)');
ok(js.includes("['taskbar-translucent', 'transparency-off'], ['taskbar-translucent', 'accent-taskbar']") && /\("taskbar-translucent", "transparency-off",/.test(tweaks) && /\("taskbar-translucent", "accent-taskbar",/.test(tweaks), 'Ajustes: translúcida y sus opuestos se excluyen (interfaz y C#)');
ok(!/"transparency-off"/.test(fs.readFileSync(path.join(root, 'Simple.cs'), 'utf8')), 'Modo simple: ya no marca «Quitar la transparencia»');
ok(/\$\('tw-all'\)\.addEventListener\('click', async \(\) => \{[\s\S]{0,600}await ask\('La mejor configuración'/.test(js), 'Ajustes: enseña la lista y pide confirmar antes de aplicar');

// La barra se repinta al momento: aviso a Explorer después de aplicar y de deshacer
ok((tweaks.match(/^[ \t]+ShellNotify\((defs|requested)\.Where/gm) || []).length === 2 && tweaks.includes('"TraySettings"'), 'Barra: Apply y Revert avisan a Explorer (TraySettings)');
ok(!/explorer\.exe|taskkill|Process\.Start\("explorer/i.test(tweaks.slice(tweaks.indexOf('static void ShellNotify'), tweaks.indexOf('static void ShellNotify') + 600)), 'Barra: no reinicia el Explorador');

// Sugerencias: un botón para lo arreglable, con lista antes; los avisos que no son problema no restan
ok(html.includes('id="chk-fixall"') && /send\(\{ cmd: 'sugFix', fixes:/.test(js), 'Sugerencias: botón «Arreglar lo posible» manda la lista');
ok(/await ask\('Arreglar lo posible'/.test(js), 'Sugerencias: pide confirmar con la lista');
ok(admin.includes('msg["fixes"] is JsonArray') && prog.includes('msg["fixes"] is JsonArray'), 'Sugerencias: con y sin permisos acepta la lista');
ok(/FixAll\(IEnumerable<string> fixes\)[\s\S]{0,200}Where\(FixAllowed\)/.test(sug), 'Sugerencias: C# filtra lo permitido (no confía en la interfaz)');
ok(!/"hz"|hz:|"hpet"/.test((sug.match(/bool FixAllowed\(string fix\) =>[^;]*;/) || [''])[0]), 'Sugerencias: Hz y HPET fuera del botón');
ok(!/"trim"|"sched"/.test((sug.match(/bool FixAllowed\(string fix\) =>[^;]*;/) || [''])[0]) && !/const chkFixable = [^\n]*'(trim|sched)'/.test(js), 'Sugerencias: TRIM y optimización de discos fuera del botón (C# e interfaz)');
const free = (js.match(/const CHK_FREE = new Set\(\[([^\]]*)\]\)/) || [])[1] || '';
ok(['net-dns', 'startup-services', 'device-disabled', 'driver-standard'].every((id) => free.includes(`'${id}'`)) && !free.includes('device-error'), 'Salud: los avisos que no son problema no restan; un error real sí');

// Actualizaciones: no se queda en «Buscando…» y el límite de GitHub no se llama «sin conexión»
ok(/upWatch = setTimeout\([\s\S]{0,300}busyBtn\(\$\('st-check'\), false/.test(js), 'Actualizaciones: el botón vuelve solo si no llega respuesta');
ok(upd.includes('TooManyRequests') && upd.includes('TagFromPageAsync') && upd.includes('UiMessage.Note($"actualizaciones'), 'Actualizaciones: plan B con la página pública y queda anotado en ui.log');

console.log(fail ? `${fail} FAIL` : 'todo OK');
process.exit(fail ? 1 : 0);
