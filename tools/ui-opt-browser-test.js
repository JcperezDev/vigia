// Uso: node tools/ui-opt-browser-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless de Analizar y sus estados HDD/SSD. Backend simulado:
// no ejecuta operaciones de disco, optimización ni solicitudes de permisos.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9363;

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
  const ch = spawn(chrome, ['--headless=new', '--disable-gpu', ...(process.env.VIGIA_UI_LIMITED === '1' ? ['--no-sandbox'] : []), '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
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
    await cdp('Network.enable'); await cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] }); await cdp('Runtime.enable'); await cdp('Page.enable');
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
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);

    await ev(`document.querySelector('.nav[data-view="storage"]').click()`); await sleep(300);
    const base = { letter:'D:',label:'Datos',media:'HDD',action:'Desfragmentar',fragmented:null,freeGb:50,totalGb:100 };
    const state = v => ({ volumes:[v,{...base,letter:'C:',label:'Sistema',media:'SSD'}],scheduled:true,trim:null });
    await emit('optStatus', state(base));
    check((await txt('#o-analyze')) === 'Analizar', 'botón Analizar');
    check((await txt('#vols')).includes('Sin analizar'), 'HDD antes de pulsar');
    check((await txt('#vols')).includes('N/D'), 'SSD sin dato TRIM');
    await sent(); await ev(`document.getElementById('o-analyze').click()`);
    const commands = await sent();
    check(commands.some(m => m.cmd === 'optStatus' && m.analyze === true) && !commands.some(m => m.cmd === 'optRun'), 'clic solo analiza');
    await emit('optStatus', state(base));
    check(await ev(`document.getElementById('o-analyze').disabled`), 'lectura anterior no termina espera');
    const error = 'Windows requiere permisos de administrador para analizar esta unidad. No se solicitaron permisos.';
    await emit('optStatus', {...state({...base,analysisError:error}),analysisRequested:true});
    check(!(await txt('#vols')).includes('Sin analizar') && (await txt('#vols')).includes(error), 'sin admin muestra motivo');
    check(!await ev(`document.getElementById('o-analyze').disabled`), 'botón recuperado al recibir resultado');
    await emit('optStatus', state({...base,fragmented:12}));
    check((await txt('#vols')).includes('12 %'), 'HDD resultado válido');
    await emit('optStatus', state({...base,fragmented:0}));
    check((await txt('#vols')).includes('0 %'), 'cero no se confunde con desconocido');
    await emit('optStatus', state({...base,analysisError:error}));
    fs.writeFileSync(path.join(outDir, 'discos.png'), Buffer.from((await cdp('Page.captureScreenshot', {format:'png'})).data,'base64'));
    check(errors.length === 0, 'sin errores JS', errors.join(' | '));
  } finally { try { ch.kill(); } catch {} }
  fs.writeFileSync(path.join(outDir, 'ui-opt-browser.txt'), results.join('\n') + '\n');
  console.log(results.join('\n')); console.log(`${results.length-fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
