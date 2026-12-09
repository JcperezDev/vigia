// Uso: node tools/ui-restos-auto-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de Apps › desinstalar: los restos se quitan solos
// (appsLeftAuto) y solo se cuenta qué pasó, sin casillas ni «Quitar lo marcado»; el modo «a la fuerza» sigue con su lista.
// No desinstala ni borra nada.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9369;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id, timer = setTimeout(() => { pending.delete(i); rej(new Error('CDP sin respuesta: ' + method)); }, 15000);
  pending.set(i, { res: r => { clearTimeout(timer); res(r); }, rej: e => { clearTimeout(timer); rej(e); } });
  ws.send(JSON.stringify({ id: i, method, params }));
});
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
  const ch = spawn(chrome, ['--headless=new', '--disable-gpu', ...(process.env.VIGIA_UI_LIMITED === '1' ? ['--no-sandbox'] : []), '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--allow-file-access-from-files', '--disable-background-networking', '--disable-sync', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); tgt = l.find((t) => t.type === 'page'); } catch { /* aún no */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Chrome no abrió WebSocket')), 15000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Chrome rechazó WebSocket')); });
    });
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await cdp('Network.enable'); await cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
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
    await ev(`try { localStorage.setItem('vigia-tour', 'done'); } catch {}`);
    await ev(`document.querySelector('.nav[data-view="apps"]').click()`); await sleep(300);
    const it = (id, kind, where, canRemove, why = null, bytes = 0) => ({ id, kind, where, scope: canRemove ? 'user' : 'machine', bytes, files: 1, canRemove, why });
    const vis = (id) => `(() => { const e = document.getElementById('${id}'); return !!e && !e.hidden && e.checkVisibility(); })()`;
    // 1) todo se pudo quitar: sin panel (el dueño: «hace mucho ruido»); basta la línea «X — Desinstalado»
    const CLEAN = { scan: { token: '0123456789abcdef', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true, null, 61440000), it('f1', 'folder', 'C:\\Users\\x\\AppData\\Local\\CeitoTweaks', true),
      it('r2', 'regkey', 'HKCU\\Software\\CeitoTweaks', true)] },
      done: { token: '0123456789abcdef', program: 'CeitoTweaks', removed: 3, failed: 0, bytes: 61440000, errors: [], backupId: 'b1', recycled: true } };
    await ev(`document.getElementById('ap-result').textContent = 'CeitoTweaks — Desinstalado'`);
    await emit('appsLeftAuto', CLEAN);
    await sleep(300);
    check(!(await ev(vis('ap-left'))), 'todo quitado: sin panel de restos');
    check((await ev(`document.getElementById('ap-result').textContent`)) === 'CeitoTweaks — Desinstalado', 'todo quitado: solo queda la línea «Desinstalado»', await ev(`document.getElementById('ap-result').textContent`));
    // 1b) se quitó casi todo pero algo se quedó: ahí sí sale el resumen
    await emit('appsLeftAuto', { scan: { token: '4444444444444444', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true, null, 61440000), it('f1', 'folder', 'C:\\Users\\x\\AppData\\Local\\CeitoTweaks', true),
      it('r2', 'regkey', 'HKCU\\Software\\CeitoTweaks', true), it('f3', 'folder', 'C:\\Program Files\\CeitoTweaks', false, 'Necesita Vigia como administrador.')] },
      done: { token: '4444444444444444', program: 'CeitoTweaks', removed: 3, failed: 0, bytes: 61440000, errors: [], backupId: 'b1', recycled: true } });
    await sleep(300);
    check(await ev(vis('ap-left')), 'algo se quedó: se ve el resumen');
    check(await ev(`document.querySelectorAll('#ap-left input[type=checkbox]').length === 0`), 'sin casillas que marcar');
    check(!(await ev(vis('ap-left-go'))), 'sin botón «Quitar lo marcado»');
    check(await ev(`document.getElementById('ap-left-h').textContent === 'Restos quitados'`), 'título «Restos quitados»');
    const r1 = await ev(`document.getElementById('ap-left-result').textContent`);
    check(r1.includes('Carpetas a la Papelera: 2.') && r1.includes('Claves del registro borradas (con copia): 1.') && r1.includes('Espacio liberado'), 'cuenta carpetas, claves y espacio', r1);
    check(await ev(vis('ap-left-undo')), 'se puede volver a poner el registro');
    check(await ev(`document.querySelectorAll('#ap-left-list li').length === 1`) && !(await ev(`document.querySelector('#ap-left .ap-left-note').checkVisibility()`)), 'solo lo que se quedó, sin nota larga');
    // 1c) con ese resumen a la vista, una desinstalación limpia lo esconde
    await emit('appsLeftAuto', CLEAN);
    await sleep(300);
    check(!(await ev(vis('ap-left'))), 'una desinstalación limpia esconde el resumen de la anterior');
    // 2) algo se quedó (pide administrador)
    await emit('appsLeftAuto', { scan: { token: 'fedcba9876543210', key: 'k', program: 'Foo', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\Foo', true), it('f1', 'folder', 'C:\\Program Files\\Foo', false, 'Necesita Vigia como administrador.')] },
      done: { token: 'fedcba9876543210', program: 'Foo', removed: 1, failed: 0, bytes: 0, errors: [], backupId: null, recycled: true } });
    await sleep(300);
    check(await ev(`document.querySelectorAll('#ap-left-list li').length === 1 && document.querySelector('#ap-left-list .why').textContent.includes('administrador')`), 'lo que se quedó sale con su motivo');
    check(await ev(`[...document.querySelectorAll('#ap-left-list button')].some((b) => b.textContent === 'Abrir')`), 'la carpeta que se quedó se puede abrir');
    check((await ev(`document.getElementById('ap-left-result').textContent`)).includes('Se quedó sin tocar: 1.'), 'cuenta lo que se quedó');
    check(!(await ev(vis('ap-left-undo'))), 'sin copia de registro, no hay «Volver a poner»');
    // 2b) la captura: el desinstalador borró 2 carpetas mientras tanto; Vigia quitó la tercera
    await emit('appsLeftAuto', { scan: { token: '3333333333333333', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true, null, 61440000), it('f1', 'folder', 'C:\\Users\\x\\AppData\\Local\\CeitoTweaks', true),
      it('f2', 'folder', 'C:\\Users\\x\\AppData\\Local\\Programs\\CeitoTweaks', true), it('f3', 'folder', 'C:\\Program Files\\CeitoTweaks', false, 'Necesita Vigia como administrador.')] },
      done: { token: '3333333333333333', program: 'CeitoTweaks', removed: 1, failed: 0, bytes: 0, errors: [], backupId: null, recycled: true, gone: 2 } });
    await sleep(300);
    const gtx = await ev(`document.getElementById('ap-left-result').textContent`);
    check(!(await ev(`document.getElementById('ap-left-result').classList.contains('bad')`)) && gtx.includes('Quitado: 1 cosa.') && gtx.includes('Ya lo había borrado su desinstalador: 2.')
      && !gtx.includes('Carpetas a la Papelera: 3') && !/no existe/.test(gtx) && (await ev(`document.getElementById('ap-left-h').textContent`)) === 'Restos quitados',
      'lo que borró el desinstalador mientras tanto: limpio, sin rojo, sin contar de más', gtx);
    // 2c) lo mismo sin nada que se quedara: sin panel
    await emit('appsLeftAuto', { scan: { token: '5555555555555555', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true), it('f1', 'folder', 'C:\\Users\\x\\AppData\\Local\\CeitoTweaks', true)] },
      done: { token: '5555555555555555', program: 'CeitoTweaks', removed: 1, failed: 0, bytes: 0, errors: [], backupId: null, recycled: true, gone: 1 } });
    await sleep(300);
    check(!(await ev(vis('ap-left'))), 'parte la borró su desinstalador y el resto Vigia: sin panel');
    // 2d) algo falló: el panel sale aunque no quede nada en la lista
    await emit('appsLeftAuto', { scan: { token: '6666666666666666', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true), it('f1', 'folder', 'C:\\Users\\x\\AppData\\Local\\CeitoTweaks', true)] },
      done: { token: '6666666666666666', program: 'CeitoTweaks', removed: 1, failed: 1, bytes: 0, errors: ['No se pudo mover a la Papelera: en uso.'], backupId: null, recycled: true } });
    await sleep(300);
    check(await ev(vis('ap-left')) && (await ev(`document.getElementById('ap-left-result').classList.contains('bad')`)) && (await ev(`document.getElementById('ap-left-result').textContent`)).includes('en uso'), 'si algo falló, el panel sale con el error');
    // 3) no dejó nada
    await ev(`document.getElementById('ap-result').textContent = 'Bar — Desinstalado'`);
    await emit('appsLeftAuto', { scan: { token: '1111111111111111', key: 'k', program: 'Bar', mode: 'after', items: [] }, done: null });
    await sleep(200);
    check(!(await ev(vis('ap-left'))) && (await ev(`document.getElementById('ap-result').textContent`)).includes('No dejó restos.'), 'sin restos: sin panel, una frase');
    // 4) a la fuerza (desinstalador roto) sigue con su lista para marcar
    await emit('appsLeftovers', { token: '2222222222222222', key: 'k', program: 'Roto', mode: 'force', items: [it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\Roto', true)] });
    await sleep(200);
    check(await ev(`document.querySelectorAll('#ap-left input[type=checkbox]').length === 1`) && await ev(vis('ap-left-go')), 'a la fuerza: sigue la lista con casillas y «Quitar lo marcado»');
    // 5) inglés: el resumen sale traducido
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('vigia-lang', 'en'); } catch {}` });
    await cdp('Page.navigate', { url }); await loaded(url); await sleep(400);
    await ev(`document.querySelector('.nav[data-view="apps"]').click()`); await sleep(300);
    await emit('appsLeftAuto', { scan: { token: '0123456789abcdef', key: 'k', program: 'CeitoTweaks', mode: 'after', items: [
      it('f0', 'folder', 'C:\\Users\\x\\AppData\\Roaming\\CeitoTweaks', true, null, 61440000), it('r2', 'regkey', 'HKCU\\Software\\CeitoTweaks', true),
      it('f1', 'folder', 'C:\\Program Files\\CeitoTweaks', false, 'Necesita Vigia como administrador.')] },
      done: { token: '0123456789abcdef', program: 'CeitoTweaks', removed: 2, failed: 0, bytes: 61440000, errors: [], backupId: 'b1', recycled: true } });
    await sleep(300);
    const en = await ev(`document.getElementById('ap-left').innerText`);
    fs.writeFileSync(path.join(outDir, 'restos-en.txt'), en);
    const es = ['Restos quitados', 'Carpetas a la Papelera', 'Claves del registro', 'Espacio liberado', 'Se quedó sin tocar', 'Cerrar', 'Abrir'].filter((w) => en.includes(w));
    check(es.length === 0 && en.includes('CeitoTweaks'), 'inglés: sin español en el resumen y el nombre sin traducir', es.join(', ') || en.slice(0, 200));
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-restos-auto.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
