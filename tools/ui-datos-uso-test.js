// Uso: node tools/ui-datos-uso-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba la pantalla «Datos de uso» de Configuración en Chrome sin ventana, con un WebView simulado.
// No toca Windows ni la red: el "backend" es este script y no se envía nada a ningún sitio.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9371;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const emit = (type, payload) => ev(`window.__emit(${JSON.stringify(type)}, ${JSON.stringify(payload)})`);
const sent = () => ev('window.__sent.splice(0)');

// lo que mandaría Program.cs con la configuración de fábrica
// con el idioma en español, como lo tiene el dueño: así los textos se comprueban tal cual se escriben
const cfgBase = { updateCheck: true, lang: 'es', timerRes: false, reportes: true, terms: 1 };
const settings = (cfg) => ({ cfg, autoStart: false, version: '0.21.21', canal: 'dev' });
const vista = JSON.stringify([
  { tipo: 'uso', instalacion: '00000000-0000-0000-0000-000000000000', version: '0.21.21', windows: 'Windows 11 26H2 (27000)', idioma: 'es', datos: { desde: '2026-11-25', veces: 3, minutos: 42, pantallas: { inicio: 3, limpieza: 1 }, acciones: { cleanScan: 1 } } },
], null, 2);

(async () => {
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--allow-file-access-from-files', '--disable-background-networking', '--disable-sync', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); tgt = l.find((t) => t.type === 'page'); } catch { /* aún no */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
      (() => { const ls = []; window.__sent = [];
        try { localStorage.setItem('vigia-lang', 'es'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    await cdp('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(100); try { if (await ev(`document.readyState === 'complete' && !!document.querySelector('.nav[data-view="settings"]')`)) break; } catch { /* navegando */ } } await sleep(300);

    const goSettings = async () => { await ev(`document.querySelector('.nav[data-view="settings"]').click()`); await sleep(200); };

    // 1. la pantalla existe y está en Configuración
    await goSettings();
    check(await ev(`!!document.getElementById('st-tel') && !!document.getElementById('st-tel-show') && !!document.getElementById('st-tel-json')`), 'Configuración tiene el interruptor, «Ver» y el recuadro');
    check(await ev(`[...document.querySelectorAll('#view-settings h2')].some((h) => h.textContent === 'Datos de uso')`), 'el título «Datos de uso» sale en Configuración');
    check(await ev(`document.getElementById('st-tel-json').hidden`), 'el recuadro empieza escondido');
    check(await ev(`document.getElementById('st-tel').closest('label').textContent.includes('Enviar datos de uso anónimos')`), 'dice «Enviar datos de uso anónimos»');
    const txt = await ev(`document.getElementById('st-tel').closest('label').textContent`);
    check(/Nunca envía tus archivos/.test(txt) && /Si lo apagas/.test(txt), 'la promesa nombra lo que nunca envía y el apagado', txt.slice(0, 60));

    // 2. el interruptor refleja lo guardado
    await emit('settings', settings({ ...cfgBase })); await sleep(200);
    check(await ev(`document.getElementById('st-tel').checked === true`), 'con la configuración de fábrica sale encendido');
    await emit('settings', settings({ ...cfgBase, reportes: false })); await sleep(200);
    check(await ev(`document.getElementById('st-tel').checked === false`), 'apagado en la configuración: sale apagado');
    await emit('settings', settings({ ...cfgBase })); await sleep(200);

    // 3. apagarlo manda settingsSet con reportes en false y avisa
    await sent();
    await ev(`document.getElementById('st-tel').click()`); await sleep(150);
    let s = await sent(); let m = s.find((x) => x.cmd === 'settingsSet');
    check(!!m && m.cfg.reportes === false, 'al apagarlo manda settingsSet con reportes = false', JSON.stringify(m && m.cfg));
    check(!!m && m.cfg.updateCheck === true && m.cfg.lang === 'es', 'no toca el resto de la configuración');
    check(await ev(`document.getElementById('st-tel-msg').textContent.includes('Apagado')`), 'avisa de que se borró lo guardado');

    // 4. apagado, «Ver» no enseña nada del PC
    await sent();
    await ev(`document.getElementById('st-tel-show').click()`); await sleep(100);
    s = await sent(); check(s.some((x) => x.cmd === 'telVista'), '«Ver» pide lo que se enviaría', JSON.stringify(s));
    await emit('telVista', { texto: vista, on: false }); await sleep(150);
    check(await ev(`!document.getElementById('st-tel-json').hidden && document.getElementById('st-tel-json').textContent.includes('apagados')`), 'apagado: el recuadro dice que no hay nada');
    check(!(await ev(`document.getElementById('st-tel-json').textContent.includes('instalacion')`)), 'apagado: no pinta ninguna fila');

    // 5. encenderlo otra vez y ver lo que saldría, palabra por palabra
    await ev(`document.getElementById('st-tel').click()`); await sleep(150);
    s = await sent(); m = s.find((x) => x.cmd === 'settingsSet');
    check(!!m && m.cfg.reportes === true, 'al encenderlo manda settingsSet con reportes = true');
    check(await ev(`document.getElementById('st-tel-json').hidden`), 'al cambiarlo el recuadro se cierra');
    await ev(`document.getElementById('st-tel-show').click()`); await sleep(100);
    await emit('telVista', { texto: vista, on: true }); await sleep(150);
    const box = await ev(`document.getElementById('st-tel-json').textContent`);
    check(box.trim() === vista.trim(), 'el recuadro enseña el texto tal cual, sin cambiarlo');
    check(/"uso"/.test(box) && /pantallas/.test(box) && !/Pickle/.test(box), 'se ve la fila de uso y no hay nombres de persona');
    check(await ev(`document.getElementById('st-tel-show').textContent === 'Ocultar'`), 'el botón pasa a «Ocultar»');
    await ev(`document.getElementById('st-tel-show').click()`); await sleep(100);
    check(await ev(`document.getElementById('st-tel-json').hidden && document.getElementById('st-tel-show').textContent === 'Ver'`), '«Ocultar» lo cierra y el botón vuelve a «Ver»');

    // 6. nada que enviar todavía
    await ev(`document.getElementById('st-tel-show').click()`); await sleep(100);
    await emit('telVista', { texto: '[]', on: true }); await sleep(150);
    check(await ev(`document.getElementById('st-tel-json').textContent.includes('Nada todavía')`), 'si no hay nada que enviar lo dice');

    // 7. cada pantalla que abres se cuenta, con su nombre y nada más
    await sent();
    await ev(`document.querySelector('.nav[data-view="storage"]').click()`); await sleep(200);
    s = await sent(); const u = s.find((x) => x.cmd === 'uso');
    check(!!u && u.vista === 'storage' && Object.keys(u).length === 2, 'al abrir una pantalla manda {cmd:uso, vista}', JSON.stringify(u));
    await sent();
    await goSettings();
    s = await sent(); check(s.some((x) => x.cmd === 'uso' && x.vista === 'settings'), 'también cuenta Configuración');

    // 8. la ayuda ya no promete que no se envía nada
    const faq = await ev(`document.getElementById('view-help') ? document.getElementById('view-help').textContent : document.body.textContent`);
    check(!/no manda datos tuyos a ning/.test(faq), 'la ayuda ya no dice «no manda datos tuyos a ningún sitio»');
    check(/datos de uso an[oó]nimos una vez al d[ií]a/i.test(faq), 'la ayuda nombra los datos de uso anónimos');

    // 9. el reporte de soporte sigue siendo a mano
    check(await ev(`document.getElementById('view-settings').textContent.includes('Este reporte no se envía solo')`), 'el reporte de soporte sigue sin enviarse solo');

    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | ').slice(0, 300));
  } catch (e) {
    check(false, 'la prueba terminó sola: ' + e.message);
  } finally {
    try { ws && ws.close(); } catch { /* ya */ }
    ch.kill();
    fs.mkdirSync(outDir, { recursive: true });
    const out = results.join('\n') + (errors.length ? `\n\nerrores de JavaScript:\n${errors.join('\n')}` : '') + `\n\n${results.length - fails} OK, ${fails} FAIL\n`;
    fs.writeFileSync(path.join(outDir, 'ui-datos-uso.txt'), out);
    process.stdout.write(out);
    process.exit(fails ? 1 : 0);
  }
})();
