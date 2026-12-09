// Uso: node tools/landing-bench-test.js <chrome.exe> <landing> <carpeta de salida>
// Prueba en Chrome headless de la sección «Medido, no prometido» de la web: sin mediciones lo dice,
// y con un bench.json de prueba (servido solo por este script, nunca escrito en landing/) dibuja y compara bien en los 5 idiomas.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, site, outDir] = process.argv;
const http = require('http');
const PORT = 9355, WEB = 9356;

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

let fake = null;   // bench.json de prueba; null = el de verdad
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  if (u === '/bench.json' && fake) { s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(fake)); return; }
  const f = path.join(path.resolve(site), u);
  if (!f.startsWith(path.resolve(site)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise((r) => srv.listen(WEB, '127.0.0.1', r));
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); tgt = l.find((x) => x.type === 'page'); } catch { /* aún no */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
      else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await cdp('Runtime.enable'); await cdp('Page.enable');
    const url = `http://127.0.0.1:${WEB}/`;
    const open = async (l) => { await cdp('Page.navigate', { url }); await loaded(url); await ev(`localStorage.setItem('vigia-lang', '${l}')`); await cdp('Page.navigate', { url }); await loaded(url); await sleep(600); };
    const txt = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent`);

    // el bench.json de verdad
    await open('es');
    const real = JSON.parse(fs.readFileSync(path.join(site, 'bench.json'), 'utf8'));
    if (!real.fps.length && !real.latency.length) {
      check((await txt('#meas-chart')).includes('Todavía no hay mediciones publicadas'), 'sin mediciones: lo dice, sin números de ejemplo');
      check(!(await txt('#meas-chart')).match(/\d/), 'sin mediciones: ni un número en el gráfico');
    } else {
      check(await ev(`document.querySelectorAll('#meas-chart .meas-group').length`) > 0, 'bench.json publicado: se dibuja');
      check((await txt('#meas-src')).startsWith('Medido con Vigia'), 'bench.json publicado: dice versión y PC', await txt('#meas-src'));
    }
    check((await txt('#meas-h')) === 'Medido, no prometido', 'título en español');

    // datos de prueba (solo en memoria)
    const F = (at, avg, low1, low01, ref) => ({ at, version: '9.9.9', pc: 'PC de prueba', seconds: 300, game: 'Juego', avg, low1, low01, ref });
    const L = (at, avgUs, maxUs, ref) => ({ at, version: '9.9.9', pc: 'PC de prueba', seconds: 60, label: 'reposo', avgUs, maxUs, ref });
    fake = { fps: [F('2026-10-30T20:00:00Z', 590, 442.5, 362.9, true), F('2026-10-31T20:00:00Z', 643.1, 491.2, 410.1), F('2026-10-31T21:00:00Z', 778.8, 601.8, 500.8)],
      latency: [L('2026-10-30T20:00:00Z', 45.283, 498.6, true), L('2026-10-31T20:00:00Z', 32.151, 344.0), L('2026-10-31T21:00:00Z', 19.925, 204.4), { at: 'x' }] };
    await open('es');
    const g = await ev(`[...document.querySelectorAll('#meas-chart .meas-group')].map((x) => [...x.querySelectorAll('.meas-val')].map((v) => v.textContent).join(' / '))`);
    check(g.length === 3 && g[0].includes('778,8 FPS (+32 %)') && g[0].includes('(+38 %)') && g[1].includes('(+9 %)') && !g[2].includes('%'), 'FPS: la nueva arriba con su %, la referencia abajo sin %', g.join(' || '));
    check((await ev(`document.querySelector('#meas-chart .meas-group:last-child .meas-glabel').textContent`)).startsWith('Referencia'), 'FPS: la referencia lo dice');
    check((await txt('#meas-src')).includes('9.9.9') && (await txt('#meas-src')).includes('PC de prueba') && (await txt('#meas-src')).includes('300 s'), 'FPS: versión, PC y duración a la vista', await txt('#meas-src'));
    await ev(`document.querySelector('#measured .seg button[data-tab=lat]').click()`); await sleep(100);
    const lg = await ev(`[...document.querySelectorAll('#meas-chart .meas-group')].map((x) => [...x.querySelectorAll('.meas-val')].map((v) => v.textContent).join(' / '))`);
    check(lg.length === 3 && lg[0].includes('19,925 µs (−56 %)') && lg[0].includes('204,4 µs (−59 %)') && lg[1].includes('(−29 %)') && !lg[2].includes('%'), 'latencia: µs y bajada en %; una sin versión no cuenta', lg.join(' || '));
    check(await ev(`document.querySelector('#meas-chart .better') !== null && document.querySelector('#meas-chart .worse') === null`), 'latencia: bajar es mejor');
    check((await txt('#meas-explain')).includes('microsegundos (µs), no en milisegundos'), 'latencia: explica que son µs');
    check(await ev(`document.querySelector('#measured .seg button[data-tab=lat]').getAttribute('aria-selected')`) === 'true', 'pestaña marcada para lectores de pantalla');

    const want = { en: ['Measured, not promised', '778.8 FPS (+32 %)', 'Average FPS'], pt: ['Medido, não prometido', '778,8 FPS (+32 %)', 'FPS médios'], fr: ['Mesuré, pas promis', '(+32 %)', 'FPS moyens'], de: ['Gemessen, nicht versprochen', '778,8 FPS (+32 %)', 'Durchschnitts-FPS'] };
    for (const [l, [h, v, leg]] of Object.entries(want)) {
      await open(l);
      const ok = (await txt('#meas-h')) === h && (await txt('#meas-chart')).includes(v) && (await txt('#meas-legend')).includes(leg) && (await txt('#meas-src')).includes('9.9.9');
      check(ok, `idioma ${l}`, `${await txt('#meas-h')} | ${(await txt('#meas-chart')).slice(0, 60)}`);
    }
    await open('es');
    const ov = await ev(`(() => { const p = document.querySelector('.meas-panel').getBoundingClientRect(); return [...document.querySelectorAll('.meas-val')].every((v) => v.getBoundingClientRect().right <= p.right + 1); })()`);
    check(ov, 'las cifras caben en el panel (1400 px)');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(300);
    const ov2 = await ev(`(() => { const p = document.querySelector('.meas-panel').getBoundingClientRect(); return p.right <= innerWidth + 1 && [...document.querySelectorAll('.meas-val')].every((v) => v.getBoundingClientRect().right <= p.right + 1); })()`);
    check(ov2, 'en móvil (390 px) también caben');
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
    srv.close();
  }
  fs.writeFileSync(path.join(outDir, 'landing-bench.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
