// Uso: node tools/ui-config-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Configuración en Chrome headless con un WebView simulado: «Desinstalar Vigia» (solo instalada, con confirmación) y
// Novedades en el idioma de la app con el novedades.json de la release.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const LANG = 'es';
const PORT = 9371;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const loaded = async (want) => { for (let i = 0; i < 100; i++) { await sleep(100); try { const r = await ev(`document.readyState + ' ' + decodeURI(location.href)`); if (r.startsWith('complete ') && r.slice(9).startsWith(decodeURI(want))) { await sleep(150); return; } } catch { /* navegando */ } } throw new Error('la página no cargó: ' + want); };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const emit = (type, payload) => ev(`window.__emit(${JSON.stringify(type)}, ${JSON.stringify(payload)})`);
const sent = () => ev('window.__sent.splice(0)');

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--allow-file-access-from-files', '--disable-background-networking', '--disable-sync', '--window-size=1400,1700', 'about:blank'], { stdio: 'ignore', windowsHide: true });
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
        try { localStorage.setItem('vigia-lang', '${LANG}'); localStorage.setItem('vigia-tour', '1'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
        // el vigilante de 90 s se acorta solo cuando la prueba lo pide
        const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, window.__fastWatch && ms === 90000 ? 150 : ms, ...a);
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    await cdp('Page.navigate', { url }); await loaded(url);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: true, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await emit('update', { current: '0.21.25', latest: '0.21.25', available: false, notes: null, size: 0, error: null });
    await sleep(300);
    check((await sent()).some((m) => m.cmd === 'uninstallInfo'), 'Configuración pregunta si se puede desinstalar');
    check(await ev(`document.getElementById('st-un').hidden`), 'sin respuesta, «Desinstalar Vigia» no sale');
    await emit('uninstallInfo', { can: false, purge: false }); await sleep(100);
    check(await ev(`document.getElementById('st-un').hidden`), 'copia sin instalar (Dev, portátil): no sale');
    await emit('uninstallInfo', { can: true, purge: true }); await sleep(100);
    check(!(await ev(`document.getElementById('st-un').hidden`)), 'instalada: sale «Desinstalar Vigia»');
    await ev(`document.querySelector('.nav[data-view="settings"]').click()`); await sleep(400); await sent();
    await ev(`document.getElementById('st-un-go').click()`); await sleep(250);
    check(await ev(`document.getElementById('ask').open`), 'pide confirmación antes');
    await ev(`document.getElementById('ask-no').click()`); await sleep(150);
    check(!(await sent()).some((m) => m.cmd === 'uninstall'), 'Cancelar no desinstala nada');
    await ev(`document.getElementById('st-un-go').click()`); await sleep(250);
    check(/Copias de seguridad/.test(await ev(`document.getElementById('ask-p').textContent`)), 'avisa que los cambios en Windows se quedan y dónde deshacerlos');
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    check(JSON.stringify((await sent()).filter((m) => m.cmd === 'uninstall')) === '[{"cmd":"uninstall","purge":true}]', 'Desinstalar manda uninstall con los datos');
    await emit('uninstallDone', { ok: false, message: 'No pude abrir el instalador de Vigia.' }); await sleep(100);
    check(!(await ev(`document.getElementById('st-un-go').disabled`)) && /No pude/.test(await ev(`document.getElementById('st-un-msg').textContent`)), 'si falla, lo dice y el botón vuelve');
    await emit('uninstallInfo', { can: true, purge: false }); await sleep(100);
    await ev(`document.getElementById('st-un-go').click()`); await sleep(250);
    check(/se quedan/.test(await ev(`document.getElementById('ask-p').textContent`)), 'instalador viejo: avisa que los datos se quedan');
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    check((await sent()).some((m) => m.cmd === 'uninstall' && m.purge === false), 'instalador viejo: uninstall sin datos');

    // Novedades en el idioma de la app: novedades.json de la release
    const news = { version: '0.21.26', es: { title: 'Configuración más limpia', items: [{ type: 'nuevo', text: 'Botón «Desinstalar Vigia».' }] },
      en: { title: 'Cleaner Settings', items: [{ type: 'nuevo', text: '«Uninstall Vigia» button.' }, { type: 'raro', text: '<b>x</b>' }] } };
    await ev(`window.vigiaI18n.set('en')`); await sleep(300);
    await emit('update', { current: '0.21.25', latest: '0.21.26', available: true, notes: '- Botón «Desinstalar Vigia».', size: 1, error: null, news: JSON.stringify(news) }); await sleep(400);
    check(await ev(`document.getElementById('st-notes').textContent.includes('«Uninstall Vigia» button.')`), 'Configuración enseña lo nuevo en inglés');
    const first = await ev(`[...document.querySelectorAll('#news-list li, #news-list .news-item')].map((x) => x.textContent).join(' | ')`);
    check(first.includes('Cleaner Settings'), 'Novedades: el título de la versión nueva sale en inglés', first.slice(0, 80));
    check(!(await ev(`document.getElementById('st-notes').innerHTML.includes('<b>')`)), 'el texto de novedades.json va como texto, no como HTML');
    await ev(`window.vigiaI18n.set('es')`); await sleep(300);
    check(await ev(`document.getElementById('st-notes').textContent.includes('Botón «Desinstalar Vigia».')`), 'al cambiar a español, cambia sin otra consulta');
    await emit('update', { current: '0.21.25', latest: '0.21.26', available: true, notes: '- Lo de siempre.', size: 1, error: null, news: '{roto' }); await sleep(300);
    check(await ev(`document.getElementById('st-notes').textContent.includes('Lo de siempre.')`), 'novedades.json roto: usa las notas de la release');
  } catch (e) { check(false, 'la prueba terminó', e.stack); }
  finally { try { ws.close(); } catch {} ch.kill(); }
  check(!errors.length, 'sin errores en la consola', errors.join(' | '));
  console.log(results.join('\n') + `\nui-config-test: ${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
