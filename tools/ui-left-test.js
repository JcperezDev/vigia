// Uso: node tools/ui-left-test.js <chrome.exe> <app/Vigia/wwwroot> <apps.json de --apps-scan> <carpeta de salida>
// Prueba de pantalla de «Lo que dejó» y «Quitar a la fuerza» en Chrome sin ventana con un WebView simulado.
// No toca Windows: el "backend" es este script y los restos son inventados.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, scanFile, outDir] = process.argv;
const PORT = 9363;
const scan = JSON.parse(fs.readFileSync(scanFile, 'utf8').replace(/^\uFEFF/, ''));
const base = scan.win32.find((a) => a.category !== 'protected' && !a.blocked && a.minMode !== 'never');
const today = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
const broken = { ...base, key: 'user::prueba-rota', name: 'Programa Roto de Prueba', display: 'Programa Roto de Prueba', publisher: 'Prueba', msi: null, installed: '2025-01-15', broken: true };
const fine = { ...base, key: 'user::prueba-sana', name: 'Programa Sano de Prueba', display: 'Programa Sano de Prueba', publisher: 'Prueba', installed: today, broken: false };
const data = { ...scan, win32: [broken, fine, ...scan.win32] };

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const emit = (type, payload) => ev(`window.__emit(${JSON.stringify(type)}, ${JSON.stringify(payload)})`);
const sent = () => ev('window.__sent.splice(0)');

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
        try { localStorage.setItem('vigia-lang', window.__lang || 'es'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    await cdp('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(100); try { if (await ev(`document.readyState === 'complete' && !!document.querySelector('.nav[data-view="apps"]')`)) break; } catch { /* navegando */ } } await sleep(300);

    // 0. abrir

    const goApps = async () => { await ev(`document.querySelector('.nav[data-view="apps"]').click()`); await sleep(150); await emit('apps', data); await sleep(300);
      await ev(`document.querySelector('#ap-tabs [data-tab="programs"]').click()`); await sleep(150); };
    await goApps();
    let s;

    // 1. desinstalador roto: aviso y botón; los demás no
    const row = (k) => `[...document.querySelectorAll('#ap-list li.ap-prog')].find((li) => li.textContent.includes(${JSON.stringify(k)}))`;
    check(await ev(`!!${row('Programa Roto de Prueba')}`), 'el programa roto sale en Programas');
    check(await ev(`[...${row('Programa Roto de Prueba')}.querySelectorAll('button')].some((b) => b.textContent === 'Quitar a la fuerza')`), 'roto: botón «Quitar a la fuerza»');
    check(await ev(`[...${row('Programa Sano de Prueba')}.querySelectorAll('button')].every((b) => b.textContent !== 'Quitar a la fuerza')`), 'sano: sin «Quitar a la fuerza»');
    check(await ev(`${row('Programa Sano de Prueba')}.classList.contains('ap-new') && ${row('Programa Sano de Prueba')}.textContent.includes('Nuevo')`), 'instalado hace poco: marca «Nuevo»');
    check(!(await ev(`${row('Programa Roto de Prueba')}.classList.contains('ap-new')`)), 'instalado hace meses: sin «Nuevo»');

    // 2. quitar a la fuerza: confirma y solo pide buscar (no borra nada)
    await sent();
    await ev(`[...${row('Programa Roto de Prueba')}.querySelectorAll('button')].find((b) => b.textContent === 'Quitar a la fuerza').click()`); await sleep(100);
    check(await ev(`document.getElementById('ask').open`), 'quitar a la fuerza pide confirmación');
    await ev(`document.getElementById('ask-no').click()`); await sleep(100);
    s = await sent(); check(!s.some((m) => m.cmd === 'appsForce'), 'si cancelas no se manda nada', JSON.stringify(s));
    await ev(`[...${row('Programa Roto de Prueba')}.querySelectorAll('button')].find((b) => b.textContent === 'Quitar a la fuerza').click()`); await sleep(100);
    await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
    s = await sent(); const f = s.find((m) => m.cmd === 'appsForce');
    check(!!f && f.key === broken.key && Object.keys(f).length === 2, 'manda appsForce con la clave y nada más', JSON.stringify(f));

    // 3. la lista: lo tuyo marcado, lo del equipo bloqueado con «Abrir»
    const items = [
      { id: 'a1', kind: 'folder', where: 'C:\\Users\\Prueba\\AppData\\Roaming\\PruebaRota', bytes: 5242880, files: 12, canRemove: true, why: null },
      { id: 'a2', kind: 'regkey', where: 'HKCU\\Software\\PruebaRota', bytes: 0, files: 3, canRemove: true, why: null },
      { id: 'a3', kind: 'folder', where: 'C:\\Program Files\\PruebaRota', bytes: 1048576, files: 2, canRemove: false, why: 'Está en una carpeta de todo el equipo: necesita administrador. Ábrela y bórrala tú si quieres.' },
      { id: 'a4', kind: 'entry', where: 'Registro: HKCU\\…\\Uninstall\\prueba-rota', bytes: 0, files: 0, canRemove: true, why: null },
    ];
    await emit('appsLeftovers', { key: broken.key, program: 'Programa Roto de Prueba', mode: 'force', token: 'tok1', items, error: null }); await sleep(100);
    check(!(await ev(`document.getElementById('ap-left').hidden`)), 'sale «Lo que dejó»');
    check(await ev(`document.querySelectorAll('#ap-left-list li').length`) === 4, 'una fila por resto');
    check(await ev(`document.getElementById('apl-a3').disabled && !document.getElementById('apl-a3').checked`), 'lo de todo el equipo no se puede marcar');
    check(await ev(`[...document.querySelectorAll('#ap-left-list li')][2].querySelector('button')?.textContent === 'Abrir'`), 'lo de todo el equipo tiene «Abrir»');
    check(await ev(`document.getElementById('ap-left-go').textContent`) === 'Quitar lo marcado (3)', 'marcadas por defecto solo las 3 tuyas', await ev(`document.getElementById('ap-left-go').textContent`));
    check(await ev(`document.getElementById('ap-left').textContent.includes('Papelera')`), 'avisa de la Papelera');
    await ev(`document.getElementById('apl-a2').click()`); await sleep(50);
    check(await ev(`document.getElementById('ap-left-go').textContent`) === 'Quitar lo marcado (2)', 'desmarcar baja la cuenta');
    await sent();
    await ev(`[...document.querySelectorAll('#ap-left-list li')][2].querySelector('button').click()`); await sleep(50);
    s = await sent(); check(s.length === 1 && s[0].cmd === 'appsLeftOpen' && s[0].id === 'a3' && s[0].token === 'tok1', '«Abrir» manda solo abrir', JSON.stringify(s));

    // 4. quitar: confirma, manda solo token e ids marcados
    await ev(`document.getElementById('ap-left-go').click()`); await sleep(100);
    const askTxt = await ev(`document.getElementById('ask-p').textContent`);
    check(/carpeta a la Papelera/.test(askTxt) && /Lo que no marcaste no se toca/.test(askTxt), 'la confirmación dice qué va a la Papelera', askTxt);
    await ev(`document.getElementById('ask-no').click()`); await sleep(100);
    s = await sent(); check(!s.some((m) => m.cmd === 'appsLeftClean'), 'cancelar no quita nada', JSON.stringify(s));
    await ev(`document.getElementById('apl-a2').click()`); await sleep(50);
    await ev(`document.getElementById('ap-left-go').click()`); await sleep(100);
    await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
    s = await sent(); const c = s.find((m) => m.cmd === 'appsLeftClean');
    check(!!c && c.token === 'tok1' && JSON.stringify([...c.ids].sort()) === '["a1","a2","a4"]' && Object.keys(c).length === 3, 'manda appsLeftClean con token e ids marcados', JSON.stringify(c));

    // 5. resultado y deshacer el registro
    await emit('appsLeftDone', { removed: 3, bytes: 5242880, recycled: true, backupId: 'bk123', errors: [], failed: false }); await sleep(100);
    const res = await ev(`document.getElementById('ap-left-result').textContent`);
    check(/Quitado: 3 cosas/.test(res) && /Papelera/.test(res), 'dice lo quitado y dónde están las carpetas', res);
    check(!(await ev(`document.getElementById('ap-left-undo').hidden`)), 'aparece «Volver a poner el registro»');
    check(await ev(`document.getElementById('ap-left-go').disabled && [...document.querySelectorAll('#ap-left-list input')].every((x) => x.disabled)`), 'después no se puede repetir con el mismo token');
    await sent();
    await ev(`document.getElementById('ap-left-undo').click()`); await sleep(50);
    s = await sent(); check(s.length === 1 && s[0].cmd === 'backupRestore' && s[0].id === 'bk123', 'deshacer manda backupRestore de esa copia', JSON.stringify(s));

    // 6. nada encontrado y errores
    await emit('appsLeftovers', { key: broken.key, program: 'Programa Roto de Prueba', mode: 'after', token: 'tok2', items: [], error: null }); await sleep(80);
    check(await ev(`document.getElementById('ap-left-sub').textContent.includes('no dejó nada')`) && await ev(`document.getElementById('ap-left-go').disabled`), 'sin restos: lo dice y no hay nada que quitar');
    await emit('appsLeftDone', { removed: 0, bytes: 0, recycled: false, backupId: null, errors: ['PruebaRota: no se tocó (abierto: prueba.exe).'], failed: true }); await sleep(80);
    check(await ev(`document.getElementById('ap-left-result').classList.contains('bad') && document.getElementById('ap-left-undo').hidden`), 'error: en rojo y sin deshacer');
    // el caso de la captura: 1 a la Papelera y 2 que el desinstalador ya había borrado: verde, sin «no existe»
    await emit('appsLeftDone', { removed: 1, bytes: 0, recycled: true, backupId: null, errors: [], failed: 0, gone: 2 }); await sleep(80);
    const gr = await ev(`document.getElementById('ap-left-result').textContent`);
    check(!(await ev(`document.getElementById('ap-left-result').classList.contains('bad')`)) && /Ya lo había borrado su desinstalador: 2/.test(gr) && !/no existe/.test(gr),
      'lo que ya no estaba: cuenta como limpio, sin rojo ni «no existe»', gr);
    await ev(`document.getElementById('ap-left-close').click()`); await sleep(50);
    check(await ev(`document.getElementById('ap-left').hidden`), '«Dejarlo así» cierra');
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'left-es.png'), Buffer.from(r.data, 'base64')));

    // 7. inglés
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('vigia-lang', 'en'); } catch {}` });
    await cdp('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(100); try { if (await ev(`document.readyState === 'complete' && !!document.querySelector('.nav[data-view="apps"]')`)) break; } catch { /* */ } } await sleep(300);
    await goApps();
    await emit('appsLeftovers', { key: broken.key, program: 'Programa Roto de Prueba', mode: 'force', token: 'tok3', items, error: null }); await sleep(300);
    fs.writeFileSync(path.join(outDir, 'list-en.txt'), await ev(`document.getElementById('view-apps').innerText`));
    const en = await ev(`document.getElementById('ap-left').innerText + ' | ' + ${row('Programa Roto de Prueba')}.innerText`);
    fs.writeFileSync(path.join(outDir, 'left-en.txt'), en);
    const esLeft = ['Lo que dejó', 'Dejarlo así', 'Quitar lo marcado', 'Papelera', 'Carpeta', 'Quitar a la fuerza', 'Abrir', 'cosas encontradas'].filter((w) => en.includes(w));
    check(esLeft.length === 0, 'inglés: sin español en «Lo que dejó»', esLeft.join(', '));
    check(en.includes('Programa Roto de Prueba') && !en.includes('Roto of'), 'inglés: el nombre del programa no se traduce');
    check(en.includes('What it left behind') && en.includes('Recycle Bin') && en.includes('Force remove'), 'inglés: textos traducidos', en.slice(0, 200));
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'left-en.png'), Buffer.from(r.data, 'base64')));
  } catch (e) { check(false, 'excepción en la prueba', e.stack); }
  finally {
    const appErr = errors.filter((e) => !/favicon|ERR_FILE_NOT_FOUND/.test(e));
    check(appErr.length === 0, 'sin errores de JavaScript', appErr.slice(0, 5).join(' | '));
    console.log(results.join('\n'));
    console.log(`UI OK=${results.filter((r) => r.startsWith('OK')).length} FAIL=${fails}`);
    try { ws?.close(); } catch { /* */ }
    ch.kill();
    process.exitCode = fails ? 1 : 0;
  }
})();
