// Uso: node tools/ui-snap-gr.js <chrome.exe> <app/Vigia/wwwroot> <carpeta con games.json/rig.json/nv.json/net.json/dns.json> <salida>
// Capturas de Juegos y Red en Chrome headless con datos leídos del PC (Vigia.exe --games-list/--rig/--nv-read/--net).
// Solo para revisar el diseño: no toca Windows; el «backend» es este script. La pantalla (Resolución) usa datos de ejemplo.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, dataDir, outDir] = process.argv;
const PORT = 9361;
const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; const t = setTimeout(() => { pending.delete(i); rej(new Error('CDP timeout: ' + method)); }, 20000); pending.set(i, { res: (x) => { clearTimeout(t); res(x); }, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const emit = (type, payload) => ev(`window.__emit(${JSON.stringify(type)}, ${JSON.stringify(payload)})`);
const errors = [];

async function shot(name, sel) {
  await ev(`document.querySelector('.main, main') && (document.querySelector('.main, main').scrollTop = 0)`);
  const h = await ev(`Math.ceil(Math.max(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().bottom + 40, 900))`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const r = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(outDir, name), Buffer.from(r.data, 'base64'));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--disable-gpu', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--allow-file-access-from-files', '--disable-background-networking', '--disable-sync', '--window-size=1400,900', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); tgt = l.find((t) => t.type === 'page'); } catch { /* aún no */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    });
    await cdp('Network.enable'); await cdp('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] }); await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const ls = []; window.__sent = [];
      try { localStorage.setItem('vigia-lang', 'es'); localStorage.setItem('vigia-tour', 'done'); } catch {}
      window.chrome = window.chrome || {};
      window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
      window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } })); })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    await cdp('Page.navigate', { url }); await sleep(1500);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], hasBattery: false, termsVersion: 'gpl-3.0' });
    await sleep(300);

    // Juegos
    const games = rd('games.json') || { games: [], multiGpu: false }, rig = rd('rig.json'), nv = rd('nv.json');
    await ev(`document.querySelector('.nav[data-view="games"]').click()`); await sleep(400);
    await emit('games', { rig: rig ? rig.checks || [] : [], library: games, fortnite: null, fps: { state: { running: false }, history: [] }, latency: { state: { running: false }, history: [], explain: [] } });
    if (nv) await emit('nv', nv.state || nv);
    await emit('display', { native: { width: 2560, height: 1440, hz: 240 }, current: { width: 2560, height: 1440, hz: 240 }, saved: null, stretched: false, options: [{ width: 1920, height: 1080 }, { width: 1440, height: 1080 }, { width: 1280, height: 960 }], extra: [], fortnite: false });
    await sleep(500);
    await shot('juegos.png', '#view-games');

    // Red
    const net = rd('net.json'), dns = rd('dns.json');
    await ev(`document.querySelector('.nav[data-view="net"]').click()`); await sleep(400);
    if (net) { await emit('netInfo', net.info); if (net.measure) await emit('netMeasure', net.measure); }
    if (dns && dns.dns) await emit('netDnsBench', dns.dns);
    await sleep(500);
    await shot('red.png', '#view-net');
    await ev(`document.getElementById('net-technical').open = true; document.getElementById('net-safety').open = true`); await sleep(200);
    await shot('red-abierta.png', '#view-net');
    console.log(errors.length ? `errores JS: ${errors.join(' | ')}` : 'sin errores JS');
  } catch (e) { console.log('FALLO ' + e.message); process.exitCode = 1; }
  finally { try { ws && ws.close(); } catch { /* */ } ch.kill(); }
})();
