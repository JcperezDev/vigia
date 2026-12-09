// Uso: node tools/ui-sug-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado: cada sugerencia muestra sus botones para
// solucionarla y cada botón manda a Vigia solo una clave (nunca una dirección). Reiniciar pide confirmación.
// Chequeo de PC: puntuación guía, grupos (para arreglar, sugerencias, todo bien) y «Copiar resumen» sin mandar nada.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir, realJson] = process.argv;   // realJson (opcional): salida de Vigia --suggest para la captura
const PORT = 9358;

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

    await ev(`document.querySelector('.nav[data-view="sug"]').click()`); await sleep(200);
    const scanOn = () => ev(`(() => { const g = document.getElementById('chk-gauge'), st = [...document.querySelectorAll('#sugs .chk-steps li')];
      const sw = document.querySelector('#chk-gauge .chk-sweep'), a = sw && getComputedStyle(sw);
      return { scanning: g.classList.contains('scanning'), digits: /\\d/.test(document.getElementById('chk-score').textContent), steps: st.map((l) => l.textContent),
        spin: !!a && a.display !== 'none' && a.animationName === 'chk-spin', dots: document.querySelectorAll('#chk-score .chk-dots > i').length }; })()`);
    { const s = await scanOn(); check(s.scanning && !s.digits && s.dots === 3 && s.spin, 'mientras revisa: anillo que gira y puntos, sin cifra (un 0 parecía nota mala)', JSON.stringify(s));
      check(s.steps.join(',') === 'Red,CPU,GPU,Memoria,Discos,Drivers', 'mientras revisa: muestra lo que se revisa', s.steps.join(',')); }
    for (const id of ['disk-crc-0', 'net-dns']) {
      await emit('suggest', { items: [{ id, level: 'info', title: 'Observación histórica', why: ['fixture'], do: [], facts: [] }], coverage: [{ id: 'fixture', state: 'ok' }] });
      check((await txt('#chk-score')) === '100', `${id}: observación sin penalización`);
      if (id === 'disk-crc-0') { const s = await scanOn(); check(!s.scanning && !s.spin && !s.steps.length, 'con el resultado se va la animación', JSON.stringify(s)); }
    }
    await emit('suggest', { items: [{ id: 'disk-health-0', level: 'warn', title: 'Sectores pendientes', why: [], do: [], facts: [] }], coverage: [{ id: 'fixture', state: 'ok' }] });
    check((await txt('#chk-score')) === '92', 'sectores pendientes conservan penalización');
    const items = [
      { id: 'lag-dpc', level: 'warn', title: 'Tu PC se traba a ratos: input lag y tirones', why: ['x'], do: ['y'], go: null, facts: ['f'], fix: null, fixLabel: null, acts: ['lat:30'] },
      { id: 'power-mode', level: 'warn', title: 'Laptop', why: ['x'], do: ['y'], go: null, facts: [], fix: 'powermode', fixLabel: 'Poner máximo rendimiento', acts: ['page:power'] },
      { id: 'net-cable', level: 'warn', title: 'Wi-Fi', why: ['x'], do: ['y'], go: null, facts: [], fix: null, fixLabel: null, acts: ['view:net'] },
      { id: 'uptime', level: 'info', title: 'Días', why: ['x'], do: ['y'], go: null, facts: [], fix: null, fixLabel: null, acts: ['reboot'] },
      { id: 'lag-dpc2', level: 'warn', title: 'Driver', why: ['x'], do: ['y'], go: null, facts: [], fix: null, fixLabel: null, acts: ['page:gpu-nvidia', 'board', 'lat:30', 'desconocido'] },
      { id: 'remap', level: 'info', title: 'Mando', why: ['x'], do: ['y'], go: null, facts: [], fix: null, fixLabel: null, acts: ['tool:taskmgr'] },
    ];
    await emit('suggest', { items, coverage: [{ id: 'fixture', state: 'ok' }], ts: 'x' }); await sleep(300);
    // cada sugerencia se busca por su id: en el chequeo salen agrupadas (para arreglar, sugerencias, todo bien)
    const sel = (i) => `#sugs li[data-id=${JSON.stringify(items[i].id)}]`;
    const labels = (i) => ev(`[...document.querySelector(${JSON.stringify(sel(i))}).querySelectorAll('button')].map((b) => b.textContent)`);
    const click = (i, t) => ev(`[...document.querySelector(${JSON.stringify(sel(i))}).querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(t)}).click()`);
    const all = await ev(`document.querySelectorAll('#sugs li.finding').length`);
    check(all === items.length, 'salen todas las sugerencias', String(all));
    const l0 = await labels(0); check(l0.includes('Medir qué driver es'), 'input lag: botón Medir qué driver es', l0.join(','));
    await sent(); await click(0, 'Medir qué driver es'); await sleep(100);
    let m = await sent(); check(m.some((x) => x.cmd === 'latencyRun' && x.seconds === 30), 'medir manda latencyRun de 30 s', JSON.stringify(m));
    await emit('latState', { active: true, phase: 'measuring', done: 12, target: 30 }); await sleep(100);
    check((await txt('#sug-msg')).includes('12 de 30'), 'enseña el avance de la medición', await txt('#sug-msg'));
    check((await labels(0)).includes('Midiendo…') && !(await labels(0)).includes('Pidiendo permiso a Windows…'), 'midiendo: el botón ya no dice «Pidiendo permiso»', (await labels(0)).join(','));
    await emit('latState', { active: false, phase: 'done', done: 30, target: 30 }); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'suggest'), 'al terminar, vuelve a revisar sola', JSON.stringify(m));
    check((await txt('#sug-msg')) === 'Medido. Revisando otra vez…', 'mientras revisa, lo dice', await txt('#sug-msg'));
    await emit('suggest', { items, coverage: [{ id: 'fixture', state: 'ok' }], ts: 'x' }); await sleep(200);
    check((await txt('#sug-msg')) === '', 'con la revisión nueva, «Revisando otra vez…» se quita', await txt('#sug-msg'));
    const l1 = await labels(1); check(l1.includes('Poner máximo rendimiento') && l1.includes('Abrir Modo de energía'), 'laptop: arreglar y abrir Configuración', l1.join(','));
    await click(1, 'Poner máximo rendimiento'); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'sugFix' && x.fix === 'powermode'), 'el arreglo va por sugFix (con copia en Vigia)', JSON.stringify(m));
    await click(1, 'Abrir Modo de energía'); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'sugOpen' && x.key === 'power'), 'abrir página manda solo la clave', JSON.stringify(m));
    await click(2, 'Medir la red otra vez'); await sleep(200);
    check(await ev(`document.querySelector('.nav[data-view="net"]').classList.contains('active') || !document.getElementById('view-net')?.hidden`), 'Wi-Fi: lleva a Red');
    await ev(`document.querySelector('.nav[data-view="sug"]').click()`); await sleep(200); await sent();
    await click(3, 'Reiniciar ahora'); await sleep(100);
    m = await sent(); check(!m.some((x) => x.cmd === 'rebootNow'), 'reiniciar: el primer clic no reinicia', JSON.stringify(m));
    check((await labels(3)).includes('¿Seguro? Reiniciar'), 'reiniciar: pide confirmar');
    await click(3, '¿Seguro? Reiniciar'); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'rebootNow'), 'reiniciar: el segundo clic sí', JSON.stringify(m));
    await emit('rebootState', { on: true }); await sleep(100);
    check(await ev(`[...document.querySelectorAll('#sug-msg button')].some((b) => b.textContent === 'Cancelar reinicio')`), 'reiniciar: se puede cancelar');
    await ev(`[...document.querySelectorAll('#sug-msg button')].find((b) => b.textContent === 'Cancelar reinicio').click()`); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'rebootCancel'), 'cancelar manda rebootCancel');
    const l4 = await labels(4); check(l4.includes('Descargar el driver de NVIDIA') && l4.includes('Drivers de tu placa') && !l4.includes('desconocido') && l4.length === 3, 'driver: sus botones, y ninguno desconocido', l4.join(','));
    await click(4, 'Drivers de tu placa'); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'sugOpen' && x.key === 'board'), 'placa: manda board');
    await click(5, 'Abrir el Administrador de tareas'); await sleep(100);
    m = await sent(); check(m.some((x) => x.cmd === 'toolOpen' && x.id === 'taskmgr'), 'herramienta: toolOpen');

    // ---- Chequeo de PC: puntuación, grupos, lo que está bien y el resumen ----
    // 4 avisos y 2 sugerencias: 100 − 4×8 − 2×2 = 64
    check(await txt('#chk-score') === '64', 'puntuación = 100 − 8 por arreglar − 2 por sugerencia', await txt('#chk-score'));
    check((await txt('#chk-counts')) === '4 para arreglar · 2 sugerencias · 0 cosas bien', 'cuenta cada grupo', await txt('#chk-counts'));
    const heads = await ev(`[...document.querySelectorAll('#sugs .chk-h span:first-child')].map((x) => x.textContent)`);
    check(JSON.stringify(heads) === JSON.stringify(['Para arreglar', 'Sugerencias']), 'grupos: para arreglar y sugerencias (sin «Todo bien» vacío)', heads.join(','));
    const order = await ev(`[...document.querySelectorAll('#sugs .chk-fix li.finding')].map((x) => x.dataset.id)`);
    check(order.length === 4 && order.every((x) => ['lag-dpc', 'power-mode', 'net-cable', 'lag-dpc2'].includes(x)), 'los avisos van en «Para arreglar»', order.join(','));
    const ok = [
      { id: 'ok-ram', level: 'ok', title: 'Memoria RAM', why: ['DDR5 a 6000 MT/s, su velocidad de fábrica (2 módulos).'], do: [], go: null, facts: [], fix: null, fixLabel: null, acts: null },
      { id: 'ok-disk-c', level: 'ok', title: 'Espacio libre en C:', why: ['Quedan 705,9 GB libres de 1863 GB.'], do: [], go: null, facts: [], fix: null, fixLabel: null, acts: null },
      { id: 'lag-ok', level: 'ok', title: 'Sin input lag de drivers', why: ['Medido a fondo.'], do: ['Nada que hacer.'], go: null, facts: [], fix: null, fixLabel: null, acts: ['lat:30:otra'] },
      { id: 'startup-many', level: 'info', title: '17 programas arrancan con Windows', why: ['x'], do: [], go: null, facts: ['A'], fix: null, fixLabel: null, acts: ['view:startup'] },
      { id: 'disk-health-0', level: 'bad', title: 'Revisa el disco C:', why: ['x'], do: ['y'], go: 'health', facts: [], fix: null, fixLabel: null, acts: null },
    ];
    await emit('suggest', { items: ok.slice(0, 3), coverage: [{ id: 'fixture', state: 'ok' }], ts: 'x' }); await sleep(200);
    check(await txt('#chk-score') === '100' && (await txt('#chk-head')) === 'Tu PC está muy bien', 'todo bien = 100 y «Tu PC está muy bien»', await txt('#chk-score') + ' ' + await txt('#chk-head'));
    check(await ev(`document.getElementById('chk-gauge').classList.contains('lv-ok')`), 'el anillo va en verde');
    check(await ev(`document.querySelectorAll('#sugs .chk-ok .chk-okitem').length`) === 3 && await ev(`document.querySelectorAll('#sugs li.finding').length`) === 0, 'lo que está bien sale en «Todo bien», no como sugerencia');
    check((await txt('#sugs .chk-okitem[data-id="ok-disk-c"]')).includes('705,9 GB'), 'lo bien enseña lo medido', await txt('#sugs .chk-okitem[data-id="ok-disk-c"]'));
    check(await ev(`[...document.querySelectorAll('#sugs .chk-okitem[data-id="lag-ok"] button')].map((b) => b.textContent).join()`) === 'Medir otra vez', 'lo ya medido y bien ofrece «Medir otra vez», no «Medir qué driver es»');
    check(await txt('#sug-count') === '' || await ev(`document.getElementById('sug-count').hidden`), 'sin nada que arreglar, el menú no enseña número');
    await emit('suggest', { items: ok, coverage: [{ id: 'fixture', state: 'ok' }], ts: 'x' }); await sleep(200);
    check(await txt('#chk-score') === '78' && (await txt('#chk-head')) === 'Hay algo importante que revisar' && await ev(`document.getElementById('chk-gauge').classList.contains('lv-bad')`),
      'un problema grave: resta 20, lo dice arriba y el anillo va en rojo', await txt('#chk-score') + ' ' + await txt('#chk-head'));
    await sent(); await ev(`[...document.querySelectorAll('#sugs li[data-id="startup-many"] button')].find((b) => b.textContent === 'Abrir Inicio de Windows').click()`); await sleep(200);
    check(await ev(`!document.getElementById('view-startup').hidden`), 'muchos programas al arrancar: lleva a Inicio de Windows');
    await ev(`document.querySelector('.nav[data-view="sug"]').click()`); await sleep(200);
    m = await sent(); check(!m.some((x) => x.cmd === 'sugFix' || x.cmd === 'rebootNow'), 'revisar y moverse no cambia nada', JSON.stringify(m.map((x) => x.cmd)));
    await ev(`(() => { window.__clip = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.__clip = x; } } }); })()`);
    await ev(`document.getElementById('chk-copy').click()`); await sleep(200);
    const clip = await ev('window.__clip') || '';
    check(clip.includes('78/100') && clip.includes('Para arreglar') && clip.includes('Todo bien') && clip.includes('Espacio libre en C: — Quedan 705,9 GB') && clip.includes('Revisa el disco C:'),
      'copiar resumen: puntuación y cada grupo con lo que sale en pantalla', clip.slice(0, 200));
    check(/- 17 programas arrancan con Windows — x\r\n    · A(\r\n|$)/.test(clip) && clip.split('    · ').length === 2,
      'copiar resumen: lleva «Lo medido» de cada sugerencia (lo que leyó Vigia), y solo donde lo hay', JSON.stringify(clip.slice(-260)));
    m = await sent(); check(m.length === 0, 'copiar no manda nada a Vigia', JSON.stringify(m));
    await emit('suggest', { items: [ok[0]], coverage: [{ id: 'ram', state: 'ok' }, { id: 'net', state: 'error' }], ts: 'x' }); await sleep(100);
    check(await txt('#chk-score') === '—' && (await txt('#chk-head')).includes('Revisión parcial'), 'un bloque falla: no da 100 ni dice que el PC está muy bien');
    check((await txt('#sugs')).includes('Red: no se pudo completar'), 'cobertura: identifica el bloque de Red que falló');
    await ev(`document.getElementById('chk-copy').click()`); await sleep(100);
    check((await ev('window.__clip')).includes('Red: no se pudo completar'), 'resumen parcial conserva la cobertura fallida');
    const unknownRam = { id: 'ram', level: 'info', title: 'Memoria RAM', why: ['No se pudo leer la velocidad de la RAM.'], do: [], go: null, facts: [], unknown: true };
    await emit('suggest', { items: [ok[0], unknownRam], coverage: [{ id: 'ram', state: 'unknown' }], ts: 'x' }); await sleep(100);
    check(await txt('#chk-score') === '—' && (await txt('#chk-head')).includes('Revisión parcial'), 'RAM desconocida: revisión parcial, no penaliza con 98');
    await emit('suggest', { items: [ok[0]], ts: 'x' }); await sleep(100);
    check(await txt('#chk-score') === '—', 'sin cobertura: no inventa revisión completa');
    { // clic real de ratón (isTrusted): antes la animación genérica del cubo tapaba la de Sugerencias
      const b = await ev(`(() => { const tour = document.getElementById('tour'); if (tour) tour.hidden = true; const e = document.getElementById('s-run'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, at = document.elementFromPoint(x, y); return { x, y, hit: !!at && e.contains(at), dis: e.disabled, cls: e.className, at: at && (at.id || at.className) }; })()`);
      check(b.hit && !b.dis, 'el botón «Analizar» está a la vista para el clic', JSON.stringify(b));
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
      await sleep(250);
      const generic = await ev(`!!document.querySelector('#view-sug .scan:not(.out)') || document.getElementById('view-sug').classList.contains('is-scanning')`);
      check(!generic, 'clic real en «Analizar»: no sale la animación genérica', String(generic));
      check((await sent()).some((m) => m.cmd === 'suggest'), 'clic real en «Analizar»: pide la revisión');
    }
    { const s = await scanOn(); check(s.scanning && !s.digits && s.steps.length === 6 && (await txt('#chk-head')) === 'Revisando…', 'al revisar de nuevo vuelve la animación y quita la lista vieja', JSON.stringify(s)); }
    const cp = await ev(`(async () => { let got = ''; navigator.clipboard.writeText = async (t) => { got = t; }; document.getElementById('chk-copy').click(); await new Promise((r) => setTimeout(r, 100)); return got; })()`);
    check(!/\b0\/100\b/.test(cp), 'el resumen copiado mientras revisa no dice 0/100', cp.split('\n')[0]);
    const dns = { id: 'net-dns', level: 'info', title: 'DNS', why: ['Solo acorta lo que tarda en abrir webs y conectar; el ping no cambia.'], do: [], go: 'net', facts: [] };
    await emit('suggest', { items: [dns], ts: 'x' }); await sleep(100);
    const dnsButton = await ev(`document.querySelector('#sugs li[data-id="net-dns"] button')?.textContent`);
    check(dnsButton === 'Abrir Red', 'DNS guardado: botón Abrir Red');
    if (dnsButton) {
      await sent(); await ev(`document.querySelector('#sugs li[data-id="net-dns"] button').click()`); await sleep(100);
      const dnsCommands = await sent();
      check(await ev(`!document.getElementById('view-net').hidden`) && !dnsCommands.some(x => /Run|Measure|Apply|Fix/i.test(x.cmd)), 'DNS: navega sin medir ni cambiar');
      await ev(`document.querySelector('.nav[data-view="sug"]').click()`);
    }
    const softInfo = [
      { id: 'tweak-hags', level: 'info', title: 'Programación de GPU por hardware (HAGS)', why: ['Depende del equipo.'], do: [], facts: [], acts: ['tool:hags'] },
      { id: 'tweak-power-ultimate', level: 'info', title: 'Plan de energía', why: ['Es opcional.'], do: [], facts: [], acts: ['tool:power'] },
      { id: 'ram', level: 'info', title: 'Memoria RAM', why: ['No se pudo leer la velocidad de todos los módulos de RAM.'], do: [], facts: [], unknown: true },
      { id: 'lag-dpc', level: 'info', title: 'Pico del sistema sin driver identificado', why: ['El máximo global no identifica un driver externo lento.'], do: [], facts: ['Lo más largo: 2,4 ms', 'Driver externo más lento: nvlddmkm.sys (100 µs)'], acts: ['lat:30:otra'] },
    ];
    await emit('suggest', { items: softInfo, coverage: [{ id: 'ram', state: 'unknown' }, { id: 'rig', state: 'ok' }], ts: 'x' }); await sleep(100);
    check(await ev(`document.querySelectorAll('#sugs .chk-info li.finding').length`) === 4 && await ev(`document.querySelectorAll('#sugs .chk-fix').length`) === 0, 'HAGS, energía y datos desconocidos se conservan como info');
    check(await ev(`document.querySelector('#sugs li[data-id="ram"] button') === null`), 'RAM desconocida: ningún botón para tocar BIOS');
    check(await ev(`document.querySelectorAll('#sugs li[data-id="lag-dpc"] button').length`) === 1 && !(await txt('#sugs li[data-id="lag-dpc"]')).includes('Descargar'), 'pico del núcleo: conserva medida sin recomendar driver de NVIDIA');
    check((await txt('#sugs li[data-id="lag-dpc"] button')) === 'Medir otra vez', 'pico ya medido: el botón dice «Medir otra vez»', await txt('#sugs li[data-id="lag-dpc"] button'));
    await sent(); await ev(`document.querySelector('#sugs li[data-id="lag-dpc"] button').click()`); await sleep(100);
    { const mm = await sent(); check(mm.some((x) => x.cmd === 'latencyRun' && x.seconds === 30), '«Medir otra vez» manda latencyRun de 30 s', JSON.stringify(mm)); }
    await emit('latState', { active: false, phase: 'idle' }); await sleep(100); await sent();
    await emit('suggest', { items: softInfo, coverage: [{ id: 'ram', state: 'unknown' }, { id: 'rig', state: 'ok' }], ts: 'x' }); await sleep(100);
    await ev(`document.querySelectorAll('.tour').forEach(x => { x.hidden = true; }); document.getElementById('sug-msg').textContent = '';`);
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'parcial.png'), Buffer.from(r.data, 'base64')));
    await emit('suggest', { items: ok, coverage: [{ id: 'rig', state: 'ok' }], ts: 'x' }); await sleep(100);
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'chequeo.png'), Buffer.from(r.data, 'base64')));
    const camera = [
      { id: 'camera-disabled-0', level: 'warn', title: 'La cámara está deshabilitada en Windows', why: [], do: ['Abre el Administrador de dispositivos y habilítala si quieres usarla. Vigia no la habilita por ti.'], facts: ['Código del dispositivo: 22'], acts: ['tool:devmgmt'] },
      { id: 'camera-privacy', level: 'warn', title: 'Windows tiene bloqueado el acceso a la cámara', why: [], do: ['Revisa el permiso.'], facts: ['Permiso global de cámara: Deny'], acts: ['page:camera-privacy'] },
      { id: 'camera-missing', level: 'info', title: 'Windows no ve ninguna cámara', why: ['Lo más común es que esté apagada con la tecla de la cámara: así Windows deja de verla del todo. Si no la usas, no pasa nada.'], do: ['Pulsa la tecla con el dibujo de una cámara.', 'En los MSI suele ser Fn + F6 (en algunos, F4 o F6 sola). También se puede encender desde MSI Center.', 'Después pulsa «Buscar la cámara otra vez».', 'Si sigue sin verla, revisa en la BIOS si la cámara está deshabilitada. Vigia no toca la BIOS, solo te lo dice.', 'Después de descartar todo eso, podría ser el flex o el módulo; requiere revisión técnica.'], facts: ['Tipos de chasis: 10', 'Fabricante: Micro-Star International Co., Ltd.', 'Cámaras presentes: 0'], acts: ['recheck:camera', 'tool:devmgmt'] },
      { id: 'ok-camera', level: 'ok', title: 'La cámara aparece sin errores', why: ['Windows la ve sin error.'], do: [], facts: ['Cámara presente sin error'] },
    ];
    await emit('suggest', { items: camera, coverage: [{ id: 'camera', state: 'ok' }], ts: 'x' }); await sleep(150);
    check(await ev(`document.querySelectorAll('#sugs .chk-fix li.finding').length`) === 2 && await ev(`!!document.querySelector('#sugs .chk-info li[data-id="camera-missing"]')`)
      && await ev(`!!document.querySelector('#sugs .chk-okitem[data-id="ok-camera"]')`), 'cámara: sin cámara va en Sugerencias, no en Para arreglar');
    await sent();
    await ev(`document.querySelector('#sugs li[data-id="camera-disabled-0"] button').click()`);
    m = await sent(); check(m.length === 1 && m[0].cmd === 'toolOpen' && m[0].id === 'devmgmt', 'cámara deshabilitada: solo abrir dispositivos');
    await ev(`document.querySelector('#sugs li[data-id="camera-privacy"] button').click()`);
    m = await sent(); check(m.length === 1 && m[0].cmd === 'sugOpen' && m[0].key === 'camera-privacy', 'cámara: privacidad manda solo clave fija');
    check(!(await txt('#sugs')).includes('Arreglar') && (await txt('#sugs li[data-id="camera-missing"]')).includes('requiere revisión técnica') && !(await txt('#sugs li[data-id="camera-missing"]')).includes('lo más probable'), 'cámara: sin arreglo automático ni avería afirmada');
    check((await txt('#sugs li[data-id="camera-missing"]')).includes('Fn + F6'), 'cámara: dice la tecla de la marca');
    await sent();
    await ev(`document.querySelector('#sugs li[data-id="camera-missing"] button').click()`);
    m = await sent(); check(m.length === 1 && m[0].cmd === 'suggest', 'cámara: «Buscar la cámara otra vez» solo vuelve a revisar', JSON.stringify(m));
    await emit('suggest', { items: camera, coverage: [{ id: 'camera', state: 'ok' }], ts: 'x' }); await sleep(150);
    check(await txt('#sug-msg') === 'Windows sigue sin ver la cámara.', 'cámara: si sigue sin verla, lo dice', await txt('#sug-msg'));
    await ev(`document.querySelector('#sugs li[data-id="camera-missing"] button').click()`); await sent();
    await emit('suggest', { items: camera.filter((c) => c.id !== 'camera-missing'), coverage: [{ id: 'camera', state: 'ok' }], ts: 'x' }); await sleep(150);
    check(await txt('#sug-msg') === 'Windows ya ve la cámara.' && await ev(`document.querySelector('#sug-msg').className`) === 'result ok', 'cámara: si ya la ve, lo dice');
    await emit('suggest', { items: camera, coverage: [{ id: 'camera', state: 'ok' }], ts: 'x' }); await sleep(150);
    check(await txt('#sug-msg') === '', 'cámara: el aviso no se queda en la siguiente revisión', await txt('#sug-msg'));
    await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }).then((r) => fs.writeFileSync(path.join(outDir, 'camera.png'), Buffer.from(r.data, 'base64')));
    await emit('suggest', { items: [], coverage: [{ id: 'camera', state: 'unknown' }], ts: 'x' }); await sleep(100);
    check(await txt('#chk-score') === '—' && (await txt('#chk-head')).includes('Revisión parcial'), 'cámara sin datos: revisión parcial');
    const audit = [
      ['device-error','warn','Windows informa de un dispositivo con error','tool:devmgmt'],
      ['driver-standard','info','Windows usa un driver estándar','page:wu-drivers'],
      ['gpu-date-0','info','La fecha del driver gráfico supera 18 meses','page:gpu-nvidia'],
      ['wifi-saving','info','Wi-Fi tiene máximo ahorro en el plan activo','tool:power'],
      ['battery-wear-0','info','La batería conserva menos del 60 % de capacidad','tool:power'],
      ['startup-services','info','Hay varios servicios de terceros automáticos','view:startup'],
      ['memory-commit','warn','La memoria comprometida supera el 90 % del límite','view:mem'],
      ['bluetooth-disabled','info','Bluetooth está deshabilitado y hay dispositivos emparejados','tool:devmgmt'],
    ].map(([id,level,title,action])=>({id,level,title,why:[],do:[],facts:[],acts:[action]}));
    await sent(); await emit('suggest',{items:audit,coverage:[{id:'devices',state:'ok'}],ts:'x'}); await sleep(100);
    check(await ev(`document.querySelectorAll('#sugs .chk-fix li.finding').length`)===2 && await ev(`document.querySelectorAll('#sugs .chk-info li.finding').length`)===4 && await ev(`document.querySelectorAll('#sugs .chk-notes li.finding').length`)===2,'auditoría: ocho tarjetas, solo errores y commit como avisos; driver estándar y servicios en «Avisos sin efecto»');
    check(await ev(`document.querySelectorAll('#sugs .finding button').length`)===8,'auditoría: cada detección conserva una acción');
    check(!(await sent()).some(x=>/Apply|Fix|Set|Enable|Off/i.test(x.cmd)),'auditoría: mostrar tarjetas no cambia ajustes');
    {
      // avisos sin efecto (no restan salud): plegados al final; «Todo bien» queda a la vista
      const mk = (id, level, title) => ({ id, level, title, why: ['x'], do: [], facts: [], acts: [] });
      const items = [mk('disk-crc-0', 'info', 'CRC D:'), mk('startup-services', 'info', 'Servicios'), mk('device-disabled', 'info', 'Deshabilitados'), mk('driver-standard', 'info', 'Driver estándar'), mk('ok-disk-c', 'ok', 'Disco C:'), mk('ok-ram', 'ok', 'RAM')];
      await emit('suggest', { items, coverage: [{ id: 'devices', state: 'ok' }], ts: 'x' }); await sleep(100);
      const order = await ev(`[...document.querySelectorAll('#sugs > *')].map((x) => x.classList.contains('chk-ok') ? 'ok' : x.classList.contains('chk-notes') ? 'notes' : x.classList.contains('chk-info') ? 'info' : x.classList.contains('sug-coverage') ? 'cov' : '?').join()`);
      check(order === 'ok,notes,cov', 'avisos sin efecto: «Todo bien» primero, avisos y cobertura plegados al final', order);
      check(await ev(`!document.querySelector('#sugs .chk-notes details').open && !document.querySelector('#sugs .chk-notes li.finding').checkVisibility()`), 'avisos sin efecto: plegados por defecto, solo se ven con un clic');
      check((await txt('#chk-score')) === '100' && (await txt('#chk-counts')) === '0 para arreglar · 0 sugerencias · 2 cosas bien · 4 avisos sin efecto', 'avisos sin efecto: salud 100 y se cuentan aparte', await txt('#chk-counts'));
      await ev(`document.querySelector('#sugs .chk-notes summary').click()`); await sleep(50);
      check(await ev(`document.querySelector('#sugs .chk-notes li.finding').checkVisibility()`), 'avisos sin efecto: un clic los despliega');
      await emit('suggest', { items, coverage: [{ id: 'devices', state: 'ok' }], ts: 'y' }); await sleep(100);
      check(await ev(`document.querySelector('#sugs .chk-notes details').open`), 'avisos sin efecto: al revisar de nuevo se respeta lo que abriste');
      await ev(`document.querySelector('#sugs .chk-notes summary').click()`); await sleep(50);
      const warnCrc = [{ ...mk('disk-crc-0', 'info', 'CRC'), unknown: true }, mk('wifi-saving', 'info', 'Wi-Fi')];
      await emit('suggest', { items: warnCrc, coverage: [{ id: 'devices', state: 'ok' }], ts: 'z' }); await sleep(100);
      check(await ev(`document.querySelectorAll('#sugs .chk-info li.finding').length`) === 2 && await ev(`!document.querySelector('#sugs .chk-notes')`), 'avisos con datos desconocidos o que restan siguen a la vista');
    }
    await emit('suggest',{items:[],coverage:[{id:'bluetooth',state:'error'},{id:'memory-commit',state:'unknown'}],ts:'x'}); await sleep(100);
    check(await txt('#chk-score')==='—' && (await txt('#chk-head')).includes('Revisión parcial'),'auditoría: falta de permisos no equivale a todo bien');
    if (realJson) {
      // captura con lo que mide Vigia en este PC (sin la ventana de bienvenida encima)
      await ev(`document.querySelectorAll('.tour').forEach((x) => { x.hidden = true; })`); await ev(`document.getElementById('sug-msg').textContent = ''`);
      const real = JSON.parse(fs.readFileSync(realJson, 'utf8'));
      await emit('suggest', real); await sleep(400);
      const complete = !!real.coverage?.length && real.coverage.every(b => b.state === 'ok') && !real.items.some(i => i.unknown);
      check(complete ? Number(await txt('#chk-score')) >= 0 : await txt('#chk-score') === '—', 'datos reales: puntuación solo con cobertura completa', await txt('#chk-score'));
      await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'chequeo-real.png'), Buffer.from(r.data, 'base64')));
    }
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } catch (e) { check(false, 'la prueba terminó', String(e && e.stack || e)); }
  finally { try { ws.close(); } catch {} ch.kill(); }
  const out = results.join('\n') + `\n\nui-sug-test: ${results.length - fails} OK, ${fails} FAIL\n`;
  fs.writeFileSync(path.join(outDir, 'ui-sug.txt'), out); console.log(out); process.exit(fails ? 1 : 0);
})();
