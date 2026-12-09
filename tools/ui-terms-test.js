// Uso: node tools/ui-terms-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de la primera pantalla (licencia y protecciones)
// de Ajustes › «Lo que no se toca», de la animación «Analizando…» y de la relectura tras aplicar. No toca Windows: el «backend» es este script.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9351;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; const timer = setTimeout(() => { pending.delete(i); rej(new Error('CDP timeout: ' + method)); }, 15000); pending.set(i, { res: x => { clearTimeout(timer); res(x); }, rej: e => { clearTimeout(timer); rej(e); } }); ws.send(JSON.stringify({ id: i, method, params })); });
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
    const zones = [{ id: 'update', title: 'Windows Update', detail: 'd1' }, { id: 'laptop', title: 'Batería y suspensión', detail: 'd2' }];
    const cfg0 = { updateCheck: true, intro: true, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: null, terms: null };
    const settings = (cfg, def, hasBattery = def.includes('laptop')) => emit('settings', { cfg, lab: false, autoStart: false, protectZones: zones, protectDefault: def, hasBattery, termsVersion: 'gpl-3.0' });
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);

    // ---------- primera vez (un portátil: «Batería y suspensión» viene marcada) ----------
    await cdp('Page.navigate', { url }); await loaded(url);
    await ev(`try { localStorage.removeItem('vigia-tour'); } catch {}`);
    await settings(cfg0, ['laptop']);
    for (let i = 0; i < 40 && !(await visible('#terms')); i++) await sleep(250);
    check(await visible('#terms'), 'primera vez: sale la pantalla de licencia y protecciones');
    check(!(await visible('#tour')), 'la bienvenida espera a que se acepte');
    const licTxt = await ev(`document.querySelector('#terms .terms-card').innerText`);
    check(licTxt.includes('GPL-3.0') && !/PolyForm|sin fines comerciales/i.test(licTxt), 'la pantalla nombra la licencia GPL-3.0 y ya no la no comercial', licTxt.replace(/\s+/g, ' ').slice(0, 260));
    const boxes = await ev(`[...document.querySelectorAll('#terms-prot input')].map((i) => i.value + ':' + i.checked).join(',')`);
    check(boxes === 'laptop:true', 'sin casilla Windows Update; en portátil, «Batería y suspensión» marcada', boxes);
    check(await ev(`document.getElementById('terms-go').disabled`) === true, '«Empezar» no se puede pulsar sin aceptar');
    await sent();
    await ev(`document.getElementById('terms-go').disabled = false; document.getElementById('terms-go').click()`); await sleep(200);
    let s = await sent();
    check(!s.some((m) => m.cmd === 'settingsSet') && await visible('#terms'), 'sin la casilla, «Empezar» no hace nada aunque lo fuercen');
    await ev(`document.getElementById('terms-go').disabled = true; document.getElementById('terms-ok').click()`);
    check(await ev(`document.getElementById('terms-go').disabled`) === false, 'al marcar la casilla se puede empezar');
    await ev(`document.getElementById('terms-go').click()`); await sleep(400);
    s = await sent();
    const set = s.find((m) => m.cmd === 'settingsSet');
    check(set && set.cfg.terms === 'gpl-3.0' && JSON.stringify(set.cfg.protect) === '["laptop"]', 'guarda la licencia aceptada y las protecciones elegidas', JSON.stringify(set && set.cfg));
    check(!(await visible('#terms')) && await visible('#tour'), 'se cierra y sigue la bienvenida');
    await ev(`document.getElementById('tour-skip').click()`); await sleep(200);

    // Protecciones conservadas en bienvenida y motor; Ajustes no contiene ese bloque.
    await settings({ ...cfg0, terms: 'gpl-3.0', protect: ['laptop'] }, ['laptop']);
    await ev(`document.querySelector('.nav[data-view="settings"]').click()`); await sleep(300);
    check(await ev(`document.getElementById('st-admin-info')?.textContent.includes('administrador') && document.getElementById('st-admin-info')?.textContent.includes('bandeja')`), 'Configuración explica permisos completos y arranque en bandeja');
    await ev(`document.getElementById('st-boot').click()`); await sleep(100);
    check((await sent()).some(m => m.cmd === 'autoStartSet' && m.on === true), 'activar inicio solicita el estado explícito');
    await emit('autoStart', { ok: false, on: false, message: 'Inicio bloqueado' }); await sleep(100);
    check(await ev(`!document.getElementById('st-boot').checked && !document.getElementById('st-boot').disabled && document.getElementById('st-boot-msg').textContent.includes('Inicio bloqueado')`), 'inicio rechazado conserva apagado y explica el bloqueo');
    await ev(`(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.__clip = x; } } }); document.getElementById('st-report').click(); })()`); await sleep(100);
    check((await sent()).some((m) => m.cmd === 'supportReport') && await ev(`document.getElementById('st-report').disabled`), 'Copiar reporte lo pide a Vigia y espera sin dejar pulsar otra vez');
    await emit('supportReport', { text: 'Vigia 0.0.0 · prueba' }); await sleep(150);
    check(await ev(`window.__clip === 'Vigia 0.0.0 · prueba' && !document.getElementById('st-report').disabled && /copiado/.test(document.getElementById('st-report-msg').textContent)`), 'el reporte llega al portapapeles y avisa que se copió');
    check(!(await sent()).some((m) => /send|upload|post|mail/i.test(m.cmd)), 'el reporte no se envía a ningún sitio: solo se copia');
    fs.writeFileSync(path.join(outDir, 'settings-admin.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check(await ev(`!document.getElementById('st-intro') && !document.getElementById('st-intro-play') && !document.querySelector('#view-settings #st-prot')`), 'Configuración sigue sin animación de entrada ni protecciones');
    await ev(`document.querySelector('.nav[data-view="tweaks"]').click()`); await sleep(300);
    check(await ev(`!document.getElementById('tw-keep') && !document.getElementById('st-prot') && !!document.getElementById('terms-prot')`), 'Ajustes sin bloque retirado, bienvenida conserva selector');
    check(await ev(`document.getElementById('pp-box').parentElement === document.getElementById('tw-groups').parentElement && document.getElementById('pp-box').classList.contains('tw-group')`), 'el plan de energía sigue dentro del mismo desplegable');
    check(await ev(`document.querySelectorAll('#view-tweaks details.tw-one').length`) === 1, 'un solo desplegable: no quedan tarjetas sueltas fuera');
    await sent();
    await settings({ ...cfg0, terms: 'gpl-3.0', protect: ['laptop'] }, [], false); await sleep(150);
    check(!(await sent()).some((m) => m.cmd === 'settingsSet'), 'releer ajustes sin el bloque no modifica protecciones guardadas');

    await ev(`document.querySelector('.nav[data-view="diag"]').click()`); await sleep(100);
    await sent();
    const mk = (app, offset) => ({ app, kind: 'Se cerró', last: new Date(Date.now()+offset).toISOString(), count: 1, level: 'info', why: 'Prueba', fix: 'Revisar', hardware: false, tech: [] });
    await emit('diagRun', { days: 7, ts: Date.now(), system: { uptimeHours: 1, os: 'Windows', build: '11', board: '', bios: '' }, items: [], crashes: [mk('Reciente', -86400000), mk('Viejo', -8*86400000), mk('Futuro', 86400000)] });
    { const text = await ev(`document.getElementById('crash-list').textContent`);
      check(text.includes('Reciente') && !text.includes('Viejo') && !text.includes('Futuro'), 'cierres: solo los últimos 7 días, sin fechas futuras', text); }
    await emit('diagRun', { days: 7, ts: Date.now(), system: { uptimeHours: 1, os: 'Windows', build: '11', board: '', bios: '' }, items: [], crashes: [mk('Viejo', -8*86400000)] });
    check(await ev(`document.getElementById('crash-list').textContent.includes('Nada se cerró')`), 'al refrescar, los antiguos salen de la lista');
    check(!(await sent()).some((m) => /delete|clear|clean/i.test(m.cmd)), 'caducar la lista no pide borrar archivos ni registros');

    // ---------- «Analizando…» al pulsar Analizar; nada al abrir la sección ----------
    const scanTxt = () => ev(`(() => { const e = document.querySelector('.view:not([hidden]) > .scan'); return e && !e.classList.contains('out') ? e.querySelector('strong').textContent : ''; })()`);
    await ev(`document.querySelector('.nav[data-view="startup"]').click()`); await sleep(200);
    check(await scanTxt() === '', 'abrir una sección no tapa nada (lectura en silencio)');
    await sent();
    const realClick = async (sel) => { const r = await ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 }); };
    await realClick('#su-reload'); await sleep(150);
    check(await scanTxt() === 'Analizando…', 'pulsar «Analizar» tapa la sección con la animación', await scanTxt());
    check(await ev(`(() => { const s = document.querySelector('#view-startup > .scan').getBoundingClientRect(), h = document.querySelector('#view-startup .head').getBoundingClientRect(); return s.top >= h.bottom - 1 && s.width > 300; })()`), 'deja a la vista el título de la sección');
    check(await ev(`document.getElementById('view-startup').getAttribute('aria-busy') === 'true'`), 'avisa a lectores de pantalla (aria-busy)');
    await sleep(300); await emit('startup', []);
    await sleep(300);
    check(await scanTxt() === 'Analizando…', 'dura al menos 1,1 s aunque la respuesta llegue antes');
    await sleep(1000);
    check(await scanTxt() === '' && await ev(`!document.querySelector('#view-startup').hasAttribute('aria-busy')`), 'se quita al llegar la respuesta');
    await realClick('#su-reload'); await sleep(700);
    fs.writeFileSync(path.join(outDir, 'analizando.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await emit('error', 'algo falló'); await sleep(400);
    check(await scanTxt() === '', 'un error quita la animación (no se queda tapada)');

    // ---------- después de aplicar bien: se vuelve a leer para que se vea lo que quedó ----------
    await ev(`document.querySelector('.nav[data-view="net"]').click()`); await sleep(300); await sent();
    // Red mide sola al entrar (DNS y velocidad): se termina esa medición antes de probar lo de después de aplicar
    await emit('netSpeed', { ok: true, downMbps: 100, upMbps: 20, downBytes: 1, upBytes: 1, server: 'MIA', error: null }); await sleep(1400); await sent();
    await emit('netDone', { ok: false, message: 'no se pudo' }); await sleep(200);
    check(await scanTxt() === '', 'si falló, no se relee ni se tapa nada (queda el mensaje del error)');
    await emit('netDone', { ok: true, message: 'Listo' }); await sleep(150);
    check(await scanTxt() === 'Comprobando que se aplicó…', 'si salió bien: «Comprobando que se aplicó…»', await scanTxt());
    await sleep(1600);
    let s3 = await sent();
    check(s3.some((m) => m.cmd === 'netRead'), 'si el PC no mandó la lectura nueva, la pide', JSON.stringify(s3));
    await emit('netInfo', { adapter: null, settings: [], dns: [] }); await sleep(1300);
    check(await scanTxt() === '', 'al llegar la lectura nueva se destapa');
    await ev(`document.querySelector('.nav[data-view="tweaks"]').click()`); await sleep(300); await sent();
    await emit('tweaksDone', { results: [{ id: 'a', ok: true }, { id: 'b', ok: false, error: 'x' }] }); await sleep(100);
    await emit('tweaks', { items: [], restorePoints: 0, laptop: false }); await sleep(200);
    s3 = await sent();
    check(!s3.some((m) => m.cmd === 'tweaksList'), 'si la lectura nueva llega sola, no se pide otra vez', JSON.stringify(s3));
    await sleep(1200);
    check(await scanTxt() === '', 'y la animación se quita');

    // ---------- ya aceptada: no vuelve a salir ----------
    await cdp('Page.navigate', { url }); await loaded(url);
    await settings({ ...cfg0, terms: 'gpl-3.0', protect: [] }, []);
    await sleep(5000);
    check(!(await visible('#terms')), 'aceptada: no vuelve a salir');
    // y si cambia la versión de la licencia, sí
    await cdp('Page.navigate', { url }); await loaded(url);
    await settings({ ...cfg0, terms: 'otra-version', protect: [] }, []);
    for (let i = 0; i < 40 && !(await visible('#terms')); i++) await sleep(250);
    check(await visible('#terms') && await ev(`[...document.querySelectorAll('#terms-prot input:checked')].length`) === 0, 'licencia nueva: vuelve a salir; en escritorio sin protecciones de fábrica');

    // ---------- animación de entrada al volver a abrirla (desde minimizada o la bandeja la lanza SetRestingAsync) ----------
    const introOn = () => ev(`!!document.querySelector('.intro') && document.documentElement.classList.contains('intro-on')`);
    const introGone = async () => { for (let i = 0; i < 60; i++) { if (!(await ev(`!!document.querySelector('.intro')`))) return true; await sleep(100); } return false; };
    await ev(`window.vigiaIntroPlay && vigiaIntroPlay()`); await sleep(120);
    check(await introOn(), 'al abrirla: sale la animación');
    check(await introGone(), 'la animación se va sola (no deja la app tapada)');
    await ev(`window.vigiaIntroPlay && vigiaIntroPlay()`); await sleep(120);
    check(await introOn(), 'al abrirla otra vez (venía de minimizada): sale de nuevo');
    await ev(`vigiaIntroPlay()`); await sleep(60);
    check(await ev(`document.querySelectorAll('.intro').length`) === 1, 'si se pide dos veces seguidas no se duplica');
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 500, button: 'left', clickCount: 1 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 500, button: 'left', clickCount: 1 });
    check(await introGone(), 'un clic la salta');
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-terms.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
