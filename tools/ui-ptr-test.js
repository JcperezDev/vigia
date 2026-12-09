// Uso: node tools/ui-ptr-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado: «Puntero del ratón» en Configuración solo lee al abrir,
// manda el puntero solo con el clic (un PNG válido y la punta), no manda nada si no hay dibujo o imagen, y enseña el resultado.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9362;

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
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; })()`);
    const txt = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
    await cdp('Page.navigate', { url }); await loaded(url);
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    await ev(`document.querySelector('.nav[data-view="settings"]').click()`); await sleep(250);
    const s0 = await sent();
    check(s0.some((m) => m.cmd === 'ptrGet'), 'al abrir Configuración se lee el puntero');
    check(!s0.some((m) => /^ptr(Set|Win)$/.test(m.cmd)), 'abrir Configuración no cambia el puntero');
    await emit('ptr', { ours: false, hand: false, windows: true, current: 'aero_arrow.cur', backupId: null }); await sleep(100);
    check(await visible('#ptr'), 'la sección sale');
    check(await ev(`!document.getElementById('ptr').open && document.querySelector('#ptr > summary #ptr-h') !== null`) && await ev(`document.getElementById('ptr-grid').checkVisibility()`) === false, 'empieza plegado: solo se ve el título');
    await ev(`document.querySelector('#ptr > summary').click()`); await sleep(200);
    check(await ev(`document.getElementById('ptr').open`) && await ev(`document.getElementById('ptr-grid').checkVisibility()`), 'un clic en «Puntero del ratón» lo despliega');
    check(!(await visible('#ptr-back')) && !(await visible('#ptr-win')), 'con el de Windows y sin copia no hay botones de volver');
    check(await ev(`document.querySelectorAll('#ptr-grid .ptr-tile').length`) === 64, '64 estilos (8 formas × 8 colores)');
    check(await ev(`document.querySelectorAll('#ptr-cats button').length`) === 8, 'filtros: Todas y 7 tipos');
    check(await ev(`[...document.querySelectorAll('#ptr-grid canvas')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; })`), 'cada estilo tiene dibujo');
    await ev(`[...document.querySelectorAll('#ptr-cats button')].find((b) => b.textContent === 'Punto y mira').click()`); await sleep(100);
    check(await ev(`document.querySelectorAll('#ptr-grid .ptr-tile').length`) === 16, 'el filtro deja solo ese tipo');
    await ev(`document.querySelector('#ptr-grid .ptr-tile[title="Mira · Verde neón"]').click()`); await sleep(80);
    check((await txt('#ptr-n1')) === 'Mira' && (await txt('#ptr-n2')) === 'Verde neón', 'el clic cambia la vista previa');
    check((await sent()).length === 0, 'elegir estilo no manda nada');
    await ev(`document.getElementById('ptr-hand').checked = true; document.getElementById('ptr-set').click()`); await sleep(150);
    let set = (await sent()).filter((m) => m.cmd === 'ptrSet');
    check(set.length === 1, 'el clic manda un puntero');
    const m1 = set[0] || {};
    check(typeof m1.png === 'string' && m1.png.startsWith('data:image/png;base64,') && m1.png.length <= 60022, 'un PNG que cabe en el mensaje', `${(m1.png || '').length} caracteres`);
    check(Math.abs(m1.hx - 64 / 127) < 1e-9 && Math.abs(m1.hy - 64 / 127) < 1e-9 && m1.hand === true && m1.pixel === false, 'la mira lleva la punta al centro y «enlaces y botones»', JSON.stringify({ hx: m1.hx, hy: m1.hy, hand: m1.hand }));
    const dims = await ev(`new Promise((r) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k]) n++; r([i.width, i.height, n]); }; i.onerror = () => r(null); i.src = ${JSON.stringify(m1.png || '')}; })`);
    check(dims && dims[0] === 128 && dims[1] === 128 && dims[2] > 100, 'el PNG es cuadrado de 128 px y tiene dibujo', JSON.stringify(dims));
    check((await txt('#ptr-set')).includes('Poniendo'), 'el botón dice que está poniendo');
    await emit('ptrDone', { ok: true, message: 'Puntero puesto en todo Windows, también en enlaces y botones.' });
    await emit('ptr', { ours: true, hand: true, windows: false, current: 'vigia-1.cur', backupId: 'bk-ptr-1' }); await sleep(120);
    check((await txt('#ptr-result')).includes('Puntero puesto') && !(await ev(`document.getElementById('ptr-result').classList.contains('bad')`)), 'enseña el resultado');
    check(await visible('#ptr-back') && await visible('#ptr-win') && (await txt('#ptr-set')).includes('Usar este puntero'), 'después salen «Volver al de antes» y «Poner el de Windows»');
    await ev(`document.getElementById('ptr-back').click()`); await sleep(80);
    const back = (await sent()).filter((m) => m.cmd === 'backupRestore');
    check(back.length === 1 && back[0].id === 'bk-ptr-1', '«Volver al de antes» restaura esa copia', JSON.stringify(back));
    await emit('backupDone', { id: 'bk-ptr-1', ok: true, message: '', errors: [] });
    await emit('ptr', { ours: false, hand: false, windows: false, current: 'otro.cur', backupId: null }); await sleep(120);
    check((await txt('#ptr-result')).includes('Puntero de antes puesto') && !(await visible('#ptr-back')), 'al volver lo dice y quita el botón');
    await ev(`document.getElementById('ptr-win').click()`); await sleep(80);
    check((await sent()).filter((m) => m.cmd === 'ptrWin').length === 1, '«Poner el de Windows» manda solo eso');
    await emit('ptr', { ours: false, hand: false, windows: true, current: 'aero_arrow.cur', backupId: null }); await sleep(80);
    await ev(`document.getElementById('ptr-size').click()`); await sleep(80);
    const sz = (await sent()).filter((m) => m.cmd === 'sugOpen');
    check(sz.length === 1 && sz[0].key === 'mousepointer', '«Cambiar el tamaño» abre la página de Windows', JSON.stringify(sz));

    // Dibujar
    await ev(`document.querySelector('#ptr-tabs [data-tab="draw"]').click()`); await sleep(100);
    check(await visible('#ptr-pad') && !(await visible('#ptr-grid')) && await visible('#ptr-center-row'), 'la pestaña Dibujar enseña la cuadrícula');
    await ev(`document.getElementById('ptr-set').click()`); await sleep(80);
    check((await sent()).length === 0 && (await txt('#ptr-result')) === 'Dibuja algo primero.', 'sin dibujo no manda nada y lo dice');
    await ev(`(() => { const p = document.getElementById('ptr-pad'), r = p.getBoundingClientRect(); p.setPointerCapture = () => {};
      for (let k = 0; k < 8; k++) { const o = { bubbles: true, button: 0, buttons: 1, pointerId: 1, clientX: r.left + (k + 0.5) * r.width / 16, clientY: r.top + (k + 0.5) * r.height / 16 }; p.dispatchEvent(new PointerEvent(k ? 'pointermove' : 'pointerdown', o)); } })()`); await sleep(80);
    await ev(`document.getElementById('ptr-set').click()`); await sleep(120);
    set = (await sent()).filter((m) => m.cmd === 'ptrSet');
    check(set.length === 1 && set[0].pixel === true && set[0].hx === 0 && set[0].hy === 0, 'el dibujo se manda como pixel con la punta arriba a la izquierda', JSON.stringify(set.map((m) => ({ pixel: m.pixel, hx: m.hx }))));
    const px = await ev(`new Promise((r) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r([g.getImageData(2, 2, 1, 1).data[3], g.getImageData(126, 2, 1, 1).data[3]]); }; i.src = ${JSON.stringify((set[0] || {}).png || '')}; })`);
    check(px && px[0] === 255 && px[1] === 0, 'pinta la casilla dibujada y deja transparente el resto', JSON.stringify(px));
    await emit('ptrDone', { ok: false, message: 'La imagen del puntero no es válida.' }); await sleep(60);
    check(await ev(`document.getElementById('ptr-result').classList.contains('bad')`), 'un fallo se marca como fallo');
    await emit('ptr', { ours: true, hand: false, windows: false, current: 'vigia-2.cur', backupId: 'bk-ptr-2' }); await sleep(60);

    // Subir imagen
    await ev(`document.querySelector('#ptr-tabs [data-tab="img"]').click()`); await sleep(80);
    await ev(`document.getElementById('ptr-set').click()`); await sleep(80);
    check((await sent()).length === 0 && (await txt('#ptr-result')) === 'Elige una imagen primero.', 'sin imagen no manda nada y lo dice');
    check(!(await ev(`document.getElementById('ptr-hand').checked`)), 'el estado leído desmarca «enlaces y botones» si la mano no es de Vigia');

    await ev(`document.querySelector('#ptr-tabs [data-tab="styles"]').click(); document.querySelector('#ptr-cats button').click()`); await sleep(100);
    check((await txt('#ptr-result')) === '' && !(await visible('#ptr-center-row')), 'al cambiar de pestaña se quita el aviso y en Estilos no sale «La punta es el centro»');
    await ev(`[...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === 'Lo exploro solo')?.click()`); await sleep(150);
    await ev(`document.getElementById('ptr').scrollIntoView()`); await sleep(150);
    { const r = await ev(`(() => { const b = document.getElementById('ptr').getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, w: b.width, h: Math.min(b.height, 1500) }; })()`);
      const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
      fs.writeFileSync(path.join(outDir, 'puntero.png'), Buffer.from(shot.data, 'base64')); }
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } catch (e) { check(false, 'excepción', e.message); }
  finally { try { ch.kill(); } catch { /* ya cerrado */ } }
  const out = results.join('\n') + `\n\nui-ptr-test: ${results.length - fails} OK, ${fails} FAIL\n`;
  fs.writeFileSync(path.join(outDir, 'ui-ptr.txt'), out);
  console.log(out);
  process.exit(fails ? 1 : 0);
})();
