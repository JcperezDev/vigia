// Uso: node tools/ui-nv-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado: la sección de NVIDIA en Juegos solo manda
// cambios con el clic en Aplicar, solo lo que cambiaste, y «Todo de fábrica» pregunta antes.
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
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
    const txt = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
    await cdp('Page.navigate', { url }); await loaded(url);
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    await ev(`document.querySelector('.nav[data-view="games"]').click()`); await sleep(200);
    check((await sent()).some((m) => m.cmd === 'nvGet'), 'al abrir Juegos se leen los ajustes de NVIDIA');
    await emit('nv', { nvidia: false, error: null, gpu: '', driver: null, rows: [] }); await sleep(150);
    check(!(await visible('#nv-box')), 'sin NVIDIA la sección no sale');
    const opt = (v, l) => ({ value: v, label: l });
    const rows = [
      { key: 'power', title: 'Modo de energía', detail: 'x', value: 5, custom: false, choices: [opt(5, 'Normal'), opt(0, 'Adaptable'), opt(1, 'Máximo rendimiento')], play: 1 },
      { key: 'vsync', title: 'Sincronización vertical', detail: 'x', value: 0x08416747, custom: true, choices: [opt(0x60925292, 'Lo decide el juego'), opt(0x08416747, 'Desactivada')], play: null },
      { key: 'shadercache', title: 'Tamaño de la caché de sombreadores', detail: 'x', value: null, custom: false, choices: [opt(10240, '10 GB')], play: null },
    ];
    await emit('nv', { nvidia: true, error: null, gpu: 'NVIDIA GeForce RTX 4070 Ti SUPER', driver: '621.01', rows }); await sleep(200);
    check(await visible('#nv-box'), 'con NVIDIA la sección sale');
    check((await txt('#nv-gpu')).includes('driver 621.01'), 'enseña la tarjeta y el driver', await txt('#nv-gpu'));
    check(await ev(`document.querySelectorAll('#nv-list select').length`) === 3, 'un desplegable por ajuste');
    check(await ev(`document.querySelector('#nv-list select[data-key="shadercache"]').value`) === '', 'un ajuste sin poner sale como «De fábrica»');
    check((await txt('#nv-sum')).startsWith('1 cambiado'), 'cuenta los cambiados de fábrica', await txt('#nv-sum'));
    check(!(await txt('#nv-list')).includes('no es el valor de fábrica') && !(await ev(`!!document.querySelector('#nv-list .nv-custom')`)), 'sin la línea «Cambiado: no es el valor de fábrica» en cada fila (ensuciaba la vista)');
    check(await ev(`document.getElementById('nv-apply').disabled`), 'sin elegir nada, Aplicar está apagado');
    await sent();
    await ev(`document.getElementById('nv-play').click()`); await sleep(100);
    check((await sent()).length === 0, '«Marcar los valores para jugar» no cambia nada por sí solo');
    check(await ev(`document.querySelector('#nv-list select[data-key="power"]').value`) === '1', 'marca Máximo rendimiento');
    check(await ev(`document.querySelector('#nv-list select[data-key="vsync"]').value`) === String(0x08416747), 'no toca lo que no tiene valor de jugar (V-Sync)');
    check((await txt('#nv-apply')) === 'Aplicar 1 cambio' && !(await ev(`document.getElementById('nv-apply').disabled`)), 'Aplicar dice cuántos cambios', await txt('#nv-apply'));
    await ev(`document.getElementById('nv-apply').click()`); await sleep(100);
    const ap = (await sent()).find((m) => m.cmd === 'nvApply');
    check(!!ap && JSON.stringify(ap.set) === '{"power":1}', 'manda solo lo cambiado', JSON.stringify(ap));
    await emit('nvDone', { ok: true, message: 'Listo: 1 ajuste cambiado.' }); await sleep(100);
    check((await txt('#nv-msg')).startsWith('Listo'), 'enseña el resultado');
    // de fábrica: pide confirmación y solo manda los cambiados
    await ev(`document.getElementById('nv-factory').click()`); await sleep(200);
    check(await visible('#ask'), '«Todo de fábrica» pregunta antes');
    check((await sent()).length === 0, 'sin confirmar no manda nada');
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    const fa = (await sent()).find((m) => m.cmd === 'nvApply');
    check(!!fa && JSON.stringify(fa.set) === '{"vsync":null}' && fa.title === 'factory', 'confirmado, vuelve a fábrica solo lo cambiado', JSON.stringify(fa));
    await emit('nv', { nvidia: true, error: 'NVIDIA: error -3 (id 0x1)', gpu: 'NVIDIA', driver: null, rows: [] }); await sleep(150);
    check((await txt('#nv-list')).includes('No se pudieron leer'), 'si el driver falla, lo dice');
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } catch (e) { check(false, 'la prueba terminó', String(e && e.stack || e)); }
  finally { try { ws.close(); } catch {} ch.kill(); }
  const out = results.join('\n') + `\n\nui-nv-test: ${results.length - fails} OK, ${fails} FAIL\n`;
  fs.writeFileSync(path.join(outDir, 'ui-nv.txt'), out); console.log(out); process.exit(fails ? 1 : 0);
})();
