// Uso: node tools/ui-news-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado: Novedades se abre sola una vez por versión
// cuando la búsqueda automática encuentra una nueva, pero NO cuando la buscas tú con «Buscar actualizaciones».
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9357;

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
        try { localStorage.setItem('vigia-lang', 'es'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
        // el vigilante de 90 s se acorta solo cuando la prueba lo pide
        const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, window.__fastWatch && ms === 90000 ? 150 : ms, ...a);
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
    const txt = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
    await cdp('Page.navigate', { url }); await loaded(url);
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    const upd = (latest, extra = {}) => ({ current: '0.21.5', latest, available: !!latest, notes: '- Mejora: algo nuevo.', size: 60000000, error: null, ...extra });
    const popOpen = () => visible('#news-pop');
    await ev(`try { localStorage.removeItem('vigia-upd-shown'); } catch {}`);
    await emit('update', { current: '0.21.5', latest: null, available: false, notes: null, size: 0, error: null });
    await sleep(300);
    check(!(await popOpen()), 'sin versión nueva, Novedades no se abre');
    // 1) la buscas tú en Configuración
    await ev(`document.querySelector('.nav[data-view="settings"]').click()`); await sleep(200);
    await sent();
    await ev(`document.getElementById('st-check').click()`); await sleep(100);
    check((await sent()).some((m) => m.cmd === 'updateCheck'), 'el botón pide buscar');
    await emit('update', upd('0.21.6')); await sleep(400);
    check(!(await popOpen()), 'al buscar tú, Novedades NO se abre sola');
    check(await visible('#st-new') && (await txt('#st-new-title')).includes('0.21.6'), 'la versión nueva sale en Configuración', await txt('#st-new-title'));
    check(await ev(`localStorage.getItem('vigia-upd-shown')`) === '0.21.6', 'cuenta como avisada');
    check(await ev(`document.getElementById('news-btn').classList.contains('has-update')`), 'el botón de Novedades marca que hay versión');
    // la búsqueda automática de fondo de la misma versión tampoco la abre después
    await emit('update', upd('0.21.6')); await sleep(400);
    check(!(await popOpen()), 'la misma versión no la vuelve a abrir la búsqueda automática');
    // 2) búsqueda automática con una versión que aún no se avisó: sí se abre una vez
    await emit('update', upd('0.21.7')); await sleep(400);
    check(await popOpen(), 'búsqueda automática con versión nueva: Novedades se abre una vez');
    check((await txt('#news-upd-t')).includes('0.21.7'), 'con el botón Actualizar de esa versión', await txt('#news-upd-t'));
    await ev(`document.getElementById('news-close').click()`); await sleep(200);
    await emit('update', upd('0.21.7')); await sleep(400);
    check(!(await popOpen()), 'cerrada, no se vuelve a abrir con la misma versión');
    // 3) buscar tú otra vez con la versión ya avisada: tampoco se abre
    await ev(`document.getElementById('st-check').click()`); await sleep(100);
    await emit('update', upd('0.21.7')); await sleep(400);
    check(!(await popOpen()), 'buscar otra vez la misma versión no abre Novedades');
    // el botón de Novedades sigue abriéndolo a mano
    await ev(`document.getElementById('news-btn').click()`); await sleep(300);
    check(await popOpen(), 'el botón de Novedades lo abre a mano');
    await ev(`document.getElementById('news-close').click()`); await sleep(200);
    // 4) GitHub no contesta: a los 90 s se suelta el botón y queda anotado en ui.log (antes no dejaba rastro)
    await ev(`window.__fastWatch = true`); await sent();
    await ev(`document.getElementById('st-check').click()`); await sleep(600);
    const m4 = await sent();
    check(m4.some((m) => m.cmd === 'updateTimeout'), 'si GitHub no contesta, se pide anotarlo en el registro', JSON.stringify(m4));
    check((await txt('#st-state')).includes('no contestó'), 'y la pantalla lo dice', await txt('#st-state'));
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } catch (e) { check(false, 'la prueba terminó', String(e && e.stack || e)); }
  finally { try { ws.close(); } catch {} ch.kill(); }
  const out = results.join('\n') + `\n\nui-news-test: ${results.length - fails} OK, ${fails} FAIL\n`;
  fs.writeFileSync(path.join(outDir, 'ui-news.txt'), out); console.log(out); process.exit(fails ? 1 : 0);
})();
