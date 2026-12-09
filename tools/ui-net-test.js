// Uso: node tools/ui-net-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de la pestaña Red (medir, DNS, ajustes)
// y del aviso de la protección del procesador. No toca Windows: el «backend» es este script.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9353;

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
    check(await ev(`!!document.querySelector('.nav[data-view="net"]')`), 'hay pestaña Red en el menú');
    await sent();
    await ev(`document.querySelector('.nav[data-view="net"]').click()`); await sleep(300);
    let s = await sent();
    check(await visible('#view-net'), 'la pestaña Red se abre');
    // como Drivers: al entrar mide sola (DNS y luego velocidad), con la animación
    check(s.some((m) => m.cmd === 'netDnsBench') && !s.some((m) => m.cmd === 'netSpeed'), 'al entrar a Red empieza a medir sola (primero los DNS)', JSON.stringify(s));
    { const l = await ev(`document.querySelector('#view-net .scan:not(.out) strong')?.textContent`); check(l === 'Probando los DNS…' && await ev(`document.getElementById('net-run').disabled`) === true, 'al entrar sale la animación y el botón queda ocupado', l); }
    check(await ev(`!document.getElementById('net-technical').open && !document.getElementById('net-safety').open`), 'detalles técnicos y cambios manuales plegados al entrar');
    check(await visible('#net-hero') && await visible('#net-run'), 'conexión y «Medir mi red» a la vista sin abrir detalles');
    await ev(`document.getElementById('net-technical').open = true; document.getElementById('net-safety').open = true`);
    check(s.some((m) => m.cmd === 'netRead'), 'al abrirla pide leer la red (sin permisos)', JSON.stringify(s));
    check(!s.some((m) => /^net(SetDns|UndoDns|Fix)$/.test(m.cmd)), 'abrir la pestaña no cambia nada');
    const adapter = { kind: 'ethernet', name: 'Ethernet', description: 'Realtek PCIe 2.5GbE', index: 7, guid: '{x}', linkMbps: 2500, ipv4: '192.168.1.20', gateway: '192.168.1.1', dns: ['192.168.1.1'], dnsV6: [], dnsManual: false, dnsPrivate: true };
    const checks = [
      { id: 'autotune', level: 'warn', title: 'Ajuste automático de TCP', detail: 'Está en «disabled»…', fix: 'autotune' },
      { id: 'nagle', level: 'info', title: 'Ajuste «Nagle» (TcpAckFrequency/TCPNoDelay)', detail: 'Otro programa…', fix: 'nagle' },
      { id: 'ipv6', level: 'ok', title: 'IPv6', detail: 'Activada, como viene en Windows.', fix: null },
    ];
    await emit('netInfo', { adapter, checks, undo: null });
    await sleep(200);
    const hero = await txt('#net-hero');
    check(hero.includes('Conectado') && hero.includes('Cable') && /2[.,]?500/.test(hero), 'arriba: conectado, cable y velocidad del enlace', hero);
    check(hero.includes('Automático (del router)') && hero.includes('192.168.1.1'), 'arriba: qué DNS usas y de dónde sale', hero);
    check(!hero.includes('DNS más rápido') && !hero.includes('Sin analizar'), 'arriba no hay una columna de «DNS más rápido» vacía', hero);
    check(!/ping/i.test(hero) && !(await ev(`!!document.getElementById('net-measure') || !!document.getElementById('net-result')`)), 'sin ping a internet ni tabla de pings (orden del dueño)', hero);
    check(await ev(`document.querySelectorAll('#net-hero > .nh-col').length`) === 3 && /Velocidad\s*Sin medir/.test(hero), 'arriba: tres columnas (conexión, tu DNS, velocidad); sin medir no inventa cifra', hero);
    check(await ev(`document.querySelectorAll('#net-hero button').length`) === 0, 'con DNS del router, arriba no hay botones');
    check(await ev(`[...document.querySelectorAll('#view-net button.primary')].map((b) => b.id).join()`) === 'net-run' && (await txt('#net-run')) === 'Midiendo…', 'un solo botón principal en la cabecera (ocupado mientras mide al entrar)');
    check(!(await visible('#net-dns')) && !(await ev(`!!document.getElementById('net-dns-run') || !!document.getElementById('net-speed-run')`)), 'sin medir no sale la tarjeta de DNS ni botones repetidos');
    check((await ev(`document.getElementById('net-run').title`)).includes('Cloudflare') && (await ev(`document.getElementById('net-run').title`)).includes('300 MB'), 'qué hace la medición (Cloudflare, datos) va en el título del botón');
    check((await txt('#net-adapter')).includes('Realtek') && (await txt('#net-adapter')).includes('192.168.1.1') && !/DNS(?!\s*$)/.test((await txt('#net-adapter')).replace('Vaciar DNS', '')), 'al lado: tarjeta, IP y router; el DNS no se repite (ya sale arriba)', await txt('#net-adapter'));
    check(await ev(`document.querySelectorAll('#net-checks > ul > li').length`) === 3, 'abierto lo que afecta; lo demás en dos líneas');
    check(await ev(`!!document.querySelector('#net-checks > ul > li.lv-warn button')`), 'lo que afecta (warn) va abierto y con su botón');
    check(await ev(`!document.querySelector('#net-checks details').open`) && (await txt('#net-checks li.net-other')).includes('sin efecto'), 'lo cambiado sin efecto (info) va plegado bajo una línea');
    check(await ev(`document.querySelectorAll('#net-checks li.net-fine.lv-ok').length`) === 1 && (await txt('#net-checks li.net-fine.lv-ok')).includes('IPv6') && !(await txt('#net-checks')).includes('Activada, como viene'), 'lo que está como viene en Windows no ocupa una fila con explicación', await txt('#net-checks'));
    check(!(await txt('#net-checks')).includes('Lo que otros programas suelen cambiar'), 'sin párrafo de introducción en Ajustes de red');
    check(await ev(`document.querySelectorAll('#net-checks li button').length`) === 2, 'solo hay botón donde hay algo que devolver');
    check(!(await visible('#net-dns-undo')), 'sin copia guardada no sale «Volver al DNS de antes»');
    check(!(await visible('#net-dns-clear')), 'sin DNS puestos a mano no sale «Quitar DNS»');
    // botón de ajuste: dos pasos
    await sent();
    await ev(`document.querySelector('#net-checks li button').click()`); await sleep(150);
    s = await sent();
    check(!s.some((m) => m.cmd === 'netFix'), 'el primer clic solo pide confirmar');
    await ev(`document.querySelector('#net-checks li button').click()`); await sleep(150);
    s = await sent();
    check(s.some((m) => m.cmd === 'netFix' && m.id === 'autotune'), 'el segundo clic manda netFix del ajuste elegido', JSON.stringify(s));
    await emit('netDone', { ok: true, message: 'Listo: vuelve a «normal» (estaba en «{0}»).' });
    await emit('netInfo', { adapter, checks: [{ ...checks[0], level: 'ok', detail: 'Normal, como viene en Windows.', fix: null }, checks[1], checks[2]], undo: null });
    await sleep(200);
    check((await txt('#net-fix-msg')).startsWith('Listo'), 'el mensaje de resultado se queda tras volver a leer', await txt('#net-fix-msg'));
    // la medida de al entrar se corta (error del puente) para probar el botón desde cero
    await emit('error', { message: 'x' }); await sleep(300);
    check(await ev(`document.getElementById('net-run').disabled`) === false && (await txt('#net-run')) === 'Medir mi red', 'cortada la medida de al entrar, el botón queda libre: «Medir mi red»');
    // «Medir mi red»: animación, DNS y después velocidad, en ese orden; la animación no se va hasta el final
    const scanInfo = () => ev(`(() => { const l = document.querySelector('#view-net .scan:not(.out)'); if (!l) return null; const svg = l.querySelector('svg.ng');
      return { label: l.querySelector('strong').textContent, subs: l.querySelectorAll('.sub').length, svg: !!svg, needle: !!(svg && svg.querySelector('.ng-needle animateTransform')), ticks: svg ? svg.querySelectorAll('.ng-tick').length : 0, pkts: svg ? svg.querySelectorAll('.ng-pkt').length : 0, line: !!(svg && svg.querySelector('.ng-line')), bars: l.querySelectorAll('.scan-bar').length, w: svg ? Math.round(svg.getBoundingClientRect().width) : 0 }; })()`);
    await sent();
    await ev(`document.getElementById('net-run').dispatchEvent(new MouseEvent('click', { bubbles: true }))`); await sleep(150);
    s = await sent();
    check(s.map((m) => m.cmd).join() === 'netDnsBench', 'Medir mi red pide primero los DNS (y nada más todavía)', JSON.stringify(s));
    let an = await scanInfo();
    check(!!an && an.svg && an.needle && an.ticks === 9 && an.pkts === 0 && !an.line && an.bars === 1 && an.w >= 150 && an.subs === 0 && an.label === 'Probando los DNS…', 'animación de Red: medidor con aguja y una sola barra de carga (sin la línea con datos debajo del medidor)', JSON.stringify(an));
    check(await ev(`document.getElementById('net-run').disabled`) === true && (await txt('#net-run')) === 'Midiendo…', 'mientras mide, el botón queda ocupado');
    await ev(`document.getElementById('net-run').click()`); await sleep(80);
    check(!(await sent()).length, 'un segundo clic mientras mide no repite nada');
    await emit('netDnsBench', { rows: [
      { id: 'current', name: 'El de tu router', primary: '192.168.1.1', secondary: null, median: 9.1, fails: 0, tries: 12, current: true },
      { id: 'cloudflare', name: 'Cloudflare', primary: '1.1.1.1', secondary: '1.0.0.1', median: 4.2, fails: 0, tries: 12, current: false },
      { id: 'quad9', name: 'Quad9', primary: '9.9.9.9', secondary: '149.112.112.112', median: null, fails: 12, tries: 12, current: false },
    ], best: 'cloudflare', note: 'Cloudflare es el más rápido desde tu conexión: las webs abren antes; el ping no cambia.' });
    await sleep(1400);
    s = await sent();
    check(s.filter((m) => m.cmd === 'netSpeed').length === 1, 'con los DNS medidos, sigue sola con la velocidad (una vez)', JSON.stringify(s));
    an = await scanInfo();
    check(!!an && an.label === 'Midiendo la velocidad…', 'la animación sigue mientras mide la velocidad', JSON.stringify(an));
    await emit('netSpeedLive', { phase: 'down', mbps: 87.4 }); await sleep(80);
    check(((await scanInfo()) || {}).label === 'Midiendo la bajada…', 'en vivo: la animación dice si mide bajada');
    await emit('netSpeedLive', { phase: 'up', mbps: 4.26 }); await sleep(80);
    check(((await scanInfo()) || {}).label === 'Midiendo la subida…', 'en vivo: y luego subida');
    await emit('netInfo', { adapter, checks, undo: null }); await sleep(1300);
    check(!!(await scanInfo()), 'una lectura de la red a medias no quita la animación antes de tiempo');
    await emit('netSpeed', { ok: true, downMbps: 103.73, upMbps: 46.52, downBytes: 100280721, upBytes: 48301504, server: 'Claro · Santo Domingo, DO', error: null }); await sleep(1400);
    check(!(await scanInfo()), 'al llegar la velocidad se quita la animación');
    { const h = await txt('#net-hero .nh-col:last-child'); check(/104\s*Mb\/s/.test(h) && /47\s*Mb\/s/.test(h) && h.includes('Bajada') && h.includes('Subida') && !/NaN|undefined|null/.test(h), 'al terminar: bajada y subida medidas arriba', h); }
    { const h = await txt('#net-hero .nh-col:last-child'); check(h.includes('Medido contra Claro · Santo Domingo, DO'), 'dice contra qué servidor se midió, para poder comparar con otros medidores', h); }
    check(await visible('#net-dns') && (await txt('#net-dns h2')) === 'DNS medidos', 'al terminar: sale la tarjeta «DNS medidos»');
    check(await ev(`document.getElementById('net-run').disabled`) === false && (await txt('#net-run')) === 'Medir otra vez', 'el botón vuelve libre y dice «Medir otra vez»');
    const order = await ev(`[...document.querySelectorAll('#net-dns-body .dns-who strong')].map((t) => t.textContent).join('|')`);
    check(order.startsWith('Cloudflare|El de tu router') && order.endsWith('Quad9'), 'ordena por respuesta medida; los que fallan al final', order);
    check(await ev(`document.querySelectorAll('#net-dns-body button').length`) === 1, '«Usar» solo en los que responden y no usas');
    check(await ev(`!document.querySelector('#net-dns-body button').classList.contains('dns-quiet')`), 'el «Usar» del recomendado se ve siempre; los demás, al pasar el ratón');
    check(await ev(`document.querySelector('#net-dns-body .dns-row.is-current .dns-tag')?.textContent`) === 'En uso', 'el que usas sale marcado «En uso»');
    check(await ev(`document.querySelector('#net-dns-body .dns-row.is-best .dns-who strong')?.textContent`) === 'Cloudflare' && (await txt('#net-dns-body .is-bad')).includes('no responde'), 'el más rápido resaltado; el que falla dice «no responde»');
    check((await txt('#net-dns-body')).includes('el ping no cambia'), 'avisa que el DNS no baja el ping');
    check(!/ping/i.test(await txt('#net-dns-body .dns-rank')), 'el tiempo del DNS nunca se llama ping', await txt('#net-dns-body'));
    check(!(await txt('#view-net .head')).includes('Medir no cambia') && !(await ev(`!!document.getElementById('net-dns-intro')`)), 'Red sin párrafos de introducción');
    // volver a entrar: con una medida de hace menos de media hora no repite; pasada la media hora, mide sola otra vez
    const reenter = async () => { await ev(`document.querySelector('.nav[data-view="diag"]').click()`); await sleep(100); await sent(); await ev(`document.querySelector('.nav[data-view="net"]').click()`); await sleep(200); return sent(); };
    s = await reenter();
    check(!s.some((m) => m.cmd === 'netDnsBench' || m.cmd === 'netSpeed') && !(await scanInfo()) && (await txt('#net-run')) === 'Medir otra vez', 'al volver a Red antes de media hora no mide otra vez (gasta datos)', JSON.stringify(s));
    await ev(`window.__now = Date.now; Date.now = () => window.__now() + 31 * 60 * 1000`);
    s = await reenter();
    check(s.filter((m) => m.cmd === 'netDnsBench').length === 1 && !!(await scanInfo()), 'pasada media hora, al volver a Red mide sola otra vez', JSON.stringify(s));
    await ev(`Date.now = window.__now`);
    await emit('error', { message: 'x' }); await sleep(300);
    // si la velocidad falla: lo dice, sin cifras; la animación también se va
    await sent(); await ev(`document.getElementById('net-run').click()`); await sleep(100);
    await emit('netDnsBench', { rows: [{ id: 'current', name: 'El de tu router', primary: '192.168.1.1', secondary: null, median: 9.1, fails: 0, tries: 12, current: true }], best: null, note: 'Tu DNS ya es el más rápido.' }); await sleep(100);
    await emit('netSpeed', { ok: false, downMbps: null, upMbps: null, downBytes: 0, upBytes: 0, server: null, error: 'No se pudo llegar al servidor de velocidad. Revisa la conexión o prueba más tarde.' }); await sleep(1400);
    { const h = await txt('#net-hero .nh-col:last-child'); check(h.includes('No se pudo medir') && h.includes('servidor de velocidad') && !/NaN|undefined|null|Mb\/s/.test(h) && !(await scanInfo()) && (await txt('#net-run')) === 'Medir otra vez', 'si falla: lo dice, sin cifras, y se quita la animación', h); }
    // un error del puente a medias no deja el botón bloqueado
    await ev(`document.getElementById('net-run').click()`); await sleep(100);
    await emit('error', { message: 'x' }); await sleep(300);
    check(await ev(`document.getElementById('net-run').disabled`) === false && !(await scanInfo()), 'si el puente falla a medias, el botón se libera y la animación se va');
    // aunque el resultado traiga pings con carga, no salen
    await emit('netSpeed', { ok: true, downMbps: 103.73, upMbps: 25.32, downBytes: 1, upBytes: 1, server: 'MIA', error: null, lat: { rise: 120, level: 'high', where: 'home' } }); await sleep(100);
    check(!/ping|línea ocupada|Se perdieron/i.test(await txt('#net-hero')), 'velocidad sin hablar de ping aunque el resultado lo traiga', await txt('#net-hero'));
    await emit('netDnsBench', { rows: [
      { id: 'current', name: 'El de tu router', primary: '192.168.1.1', secondary: null, median: 9.1, fails: 0, tries: 12, current: true },
      { id: 'cloudflare', name: 'Cloudflare', primary: '1.1.1.1', secondary: '1.0.0.1', median: 4.2, fails: 0, tries: 12, current: false },
      { id: 'quad9', name: 'Quad9', primary: '9.9.9.9', secondary: '149.112.112.112', median: null, fails: 12, tries: 12, current: false },
    ], best: 'cloudflare', note: 'Cloudflare es el más rápido desde tu conexión: las webs abren antes; el ping no cambia.' }); await sleep(100);
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'red-carga.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: await ev(`(() => { const e = document.getElementById('net-hero'); e.scrollIntoView({ block: 'start' }); const r = e.getBoundingClientRect(), d = document.getElementById('net-dns').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: d.bottom - r.top, scale: 1 }; })()`) })).data, 'base64'));
    // Protege tu red: ajustes del catálogo con su botón, confirmación y deshacer
    const cat = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../app/Vigia/tweaks.json'), 'utf8').replace(/^\uFEFF/, ''));
    const tw = (id, title, state, extra = {}) => ({ id, group: 'Red', title: cat.find((c) => c.id === id)?.title || title, detail: cat.find((c) => c.id === id)?.detail || `Qué hace ${id}.`, risk: 'bajo', source: '', reboot: id !== 'llmnr-off', tested: false, state, hasBackup: false, blocked: null, status: 'optional', note: null, ask: `Qué puede fallar con ${id}.`, own: false, ...extra });
    await emit('tweaks', { items: [tw('llmnr-off', 'LLMNR', 'off'), tw('netbios-off', 'NetBIOS', 'applied', { hasBackup: true }), tw('wpad-off', 'WPAD', 'applied'), tw('smb1-off', 'SMB1', 'applied', { group: 'Windows' }), tw('p2p-updates-off', 'P2P', 'off', { group: 'Actualizaciones' }), tw('otra', 'Otra', 'off', { group: 'Windows' })], laptop: false });
    await sleep(150);
    check(await ev(`document.querySelectorAll('#net-tw-list > li').length`) === 5, 'Protege tu red: solo los ajustes de red del catálogo (no los demás)', await txt('#net-tw-list'));
    check((await txt('#net-tw')).includes('No cambian tu ping'), 'Protege tu red: no promete mejor ping');
    check(await ev(`[...document.querySelectorAll('#net-tw-list .net-tw-short')].every((p) => p.title.startsWith(p.textContent) && getComputedStyle(p).webkitLineClamp === '1')`), 'Protege tu red: cada detalle en una línea; entero al pasar el ratón');
    const twBtns = await ev(`[...document.querySelectorAll('#net-tw-list button')].map((b) => b.dataset.tw + ':' + b.textContent).join()`);
    check(twBtns === 'llmnr-off:Activar,netbios-off:Deshacer,p2p-updates-off:Activar', 'sin activar = «Activar»; activado con copia = «Deshacer»; ya lo tenías = sin botón', twBtns);
    check((await txt('#net-tw-list')).includes('Ya lo tenías así.'), 'lo que ya tenías puesto lo dice, sin botón');
    await sent();
    await ev(`document.querySelector('#net-tw-list button[data-tw="llmnr-off"]').click()`); await sleep(150);
    check(!(await sent()).some((m) => m.cmd === 'tweaksApply') && await ev(`document.getElementById('ask').open`) && (await txt('#ask-p')).includes('Qué puede fallar con llmnr-off'), 'Activar: primero pregunta y cuenta qué puede fallar');
    await ev(`document.getElementById('ask-no').click()`); await sleep(120);
    check(!(await sent()).some((m) => m.cmd === 'tweaksApply'), 'si dices que no, no cambia nada');
    await ev(`document.querySelector('#net-tw-list button[data-tw="llmnr-off"]').click()`); await sleep(150);
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    s = await sent();
    check(s.some((m) => m.cmd === 'tweaksApply' && JSON.stringify(m.ids) === '["llmnr-off"]'), 'confirmado: aplica solo ese ajuste (con la copia del motor de Ajustes)', JSON.stringify(s));
    await emit('tweaksDone', { ok: true, needsReboot: false, results: [{ id: 'llmnr-off', ok: true, state: 'applied', error: null }], restorePoint: false }); await sleep(120);
    await emit('tweaks', { items: [tw('llmnr-off', 'LLMNR', 'applied', { hasBackup: true }), tw('netbios-off', 'NetBIOS', 'applied', { hasBackup: true }), tw('wpad-off', 'WPAD', 'applied'), tw('smb1-off', 'SMB1', 'applied', { group: 'Windows' }), tw('p2p-updates-off', 'P2P', 'off', { group: 'Actualizaciones' })], laptop: false }); await sleep(120);
    const rowMsg = await txt('#net-tw-list li:first-child .net-tw-msg');
    check(rowMsg.startsWith('Listo') && rowMsg.includes('Copias') && (await txt('#net-tw-list li:first-child button')) === 'Deshacer', 'el resultado sale en la fila de ese ajuste, que pasa a «Deshacer»', rowMsg);
    await ev(`document.querySelector('#net-tw-list button[data-tw="netbios-off"]').click()`); await sleep(120);
    check((await sent()).some((m) => m.cmd === 'tweaksRevert' && JSON.stringify(m.ids) === '["netbios-off"]'), 'Deshacer manda tweaksRevert de ese ajuste');
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'red-protege.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: await ev(`(() => { const e = document.getElementById('net-tw'); e.scrollIntoView({ block: 'start' }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 }; })()`) })).data, 'base64'));
    const gap = await ev(`(() => { const c = document.getElementById('net-adapter'), t = c.querySelector('.net-tools'), l = t.previousElementSibling; return Math.round(t.getBoundingClientRect().top - l.getBoundingClientRect().bottom); })()`);
    check(gap < 40, 'Tu conexión: los botones van justo debajo de los datos, sin hueco', `${gap}px`);
    // Red es para todo, no para un juego: sin selector de juegos ni DNS por juego
    check(!(await ev(`!!document.getElementById('net-for') || !!document.querySelector('.net-chip')`)) && !/Fortnite|Valorant/.test(await txt('#view-net')), 'Red: sin selector de juegos', await txt('#net-dns'));
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, dialog:not(#ask), .modal, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'red-arriba.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: await ev(`(() => { const e = document.getElementById('net-hero'); e.scrollIntoView({ block: 'start' }); const r = e.getBoundingClientRect(), d = document.getElementById('net-dns').getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: d.bottom - r.top, scale: 1 }; })()`) })).data, 'base64'));
    await sent();
    await ev(`document.querySelector('#net-dns-body button').click()`); await sleep(100);
    check(!(await sent()).some((m) => m.cmd === 'netSetDns'), 'cambiar DNS pide confirmar');
    await ev(`document.querySelector('#net-dns-body button').click()`); await sleep(150);
    s = await sent();
    check(s.some((m) => m.cmd === 'netSetDns' && m.id === 'cloudflare'), 'confirmado: manda netSetDns del elegido', JSON.stringify(s));
    await emit('netDone', { ok: true, message: 'Listo: ahora usas {0}.' });
    await emit('netInfo', { adapter: { ...adapter, dns: ['1.1.1.1', '1.0.0.1'], dnsManual: true }, checks, undo: { at: '2026-10-31T20:00:00', adapter: '{x}', manual: null },
      manual: [{ guid: '{x}', name: 'Ethernet', v6: false, servers: ['1.1.1.1', '1.0.0.1'], private: false }] });
    await sleep(200);
    check((await txt('#net-dns-msg')).startsWith('Listo'), 'el resultado del DNS sale bajo DNS', await txt('#net-dns-msg'));
    check(await visible('#net-dns-undo'), 'con copia guardada sale «Volver al DNS de antes»');
    check(await visible('#net-dns-clear'), 'con copia guardada también se puede «Quitar DNS» (antes solo salía «Volver al DNS de antes», que pone otro DNS a mano)');
    check(await ev(`document.querySelector('#net-dns-body .dns-row.is-current .dns-who strong')?.textContent`) === 'Cloudflare', 'tras cambiar, «En uso» pasa al nuevo DNS');
    await sleep(1600);
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, dialog:not(#ask), .modal, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'red-dns.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await sent();
    await ev(`document.getElementById('net-dns-undo').click()`); await sleep(150);
    check((await sent()).some((m) => m.cmd === 'netUndoDns'), '«Volver al DNS de antes» manda netUndoDns');
    await emit('netInfo', { adapter, checks, undo: null }); await sleep(150);
    check(!(await visible('#net-dns-undo')), 'tras volver, desaparece el botón');
    await emit('netInfo', { adapter, checks, undo: null, manual: [{ guid: '{y}', name: 'Ethernet', v6: false, servers: ['192.168.1.53'], private: true }] }); await sleep(150);
    check(!(await visible('#net-dns-clear')), 'un DNS de tu propia red (router, Pi-hole) no se ofrece quitar');
    const manual = [{ guid: '{x}', name: 'Ethernet', v6: false, servers: ['9.9.9.9', '149.112.112.112'], private: false },
      { guid: '{x}', name: 'Ethernet', v6: true, servers: ['2620:fe::fe'], private: false },
      { guid: '{w}', name: 'Wi-Fi', v6: false, servers: ['8.8.8.8'], private: false },
      { guid: '{y}', name: 'Ethernet 2', v6: false, servers: ['192.168.1.53'], private: true }];
    await emit('netInfo', { adapter: { ...adapter, dns: ['9.9.9.9', '149.112.112.112'], dnsManual: true, dnsPrivate: false }, dnsName: 'Quad9', checks, undo: null, manual }); await sleep(150);
    check((await txt('#net-hero')).includes('Quad9') && await visible('#net-dns-clear') && !(await visible('#net-dns-undo')), 'DNS puesto a mano sin copia: dice cuál es y ofrece «Quitar DNS»', await txt('#net-hero'));
    await sent(); await ev(`document.getElementById('net-dns-clear').click()`); await sleep(150);
    const askTxt = await txt('#ask-p');
    check(await ev(`document.getElementById('ask').open`) && askTxt.includes('Ethernet: 9.9.9.9, 149.112.112.112') && askTxt.includes('Ethernet (IPv6): 2620:fe::fe') && askTxt.includes('Wi-Fi: 8.8.8.8') && !askTxt.includes('192.168.1.53'),
      'antes de quitar enseña la lista: cada conexión, IPv4 e IPv6, sin los DNS de tu red', askTxt);
    check(!(await sent()).some((m) => m.cmd === 'netClearDns'), 'sin confirmar no se quita nada');
    await ev(`document.getElementById('ask-no').click()`); await sleep(100);
    check(!(await sent()).some((m) => m.cmd === 'netClearDns'), 'con «Cancelar» no se quita nada');
    await ev(`document.getElementById('net-dns-clear').click()`); await sleep(150); await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    s = await sent();
    check(s.filter((m) => m.cmd === 'netClearDns').length === 1 && !s.some((m) => m.cmd === 'netSetDns'), 'confirmado: manda netClearDns una vez (todas las conexiones), sin la vía vieja', JSON.stringify(s));
    await emit('netDone', { ok: true, message: 'Listo: se quitaron los DNS puestos a mano en 3 sitios y vuelve a darlos tu router.' });
    await emit('netInfo', { adapter, checks, undo: { at: '2026-11-05T12:00:00', adapter: '{x}', manual: ['9.9.9.9'], cleared: manual.slice(0, 3) }, manual: [manual[3]] }); await sleep(150);
    check(!(await visible('#net-dns-clear')) && await visible('#net-dns-undo') && (await txt('#net-hero')).includes('Automático'), 'tras quitar: DNS del router, sin «Quitar DNS» y con «Volver al DNS de antes»', await txt('#net-hero'));
    // «Vaciar DNS» siempre; «Renovar IP» solo si la dirección la da el router, y pide confirmar
    await emit('netInfo', { adapter: { ...adapter, dhcp: false }, checks, undo: null }); await sleep(150);
    check(await visible('#net-flush') && !(await visible('#net-renew')), 'dirección puesta a mano: «Vaciar DNS» sí, «Renovar IP» no');
    await emit('netInfo', { adapter: { ...adapter, dhcp: true }, checks, undo: null }); await sleep(150);
    check(await visible('#net-flush') && await visible('#net-renew'), 'dirección del router: salen «Vaciar DNS» y «Renovar IP»');
    await sent(); await ev(`document.getElementById('net-flush').click()`); await sleep(120);
    check((await sent()).some((m) => m.cmd === 'netFlush'), '«Vaciar DNS» manda netFlush de una vez (no cambia ajustes)');
    await emit('netDone', { ok: true, message: 'Listo: caché de DNS limpia.' }); await sleep(120);
    check((await txt('#net-dns-msg')).startsWith('Listo'), 'el resultado de vaciar sale bajo DNS', await txt('#net-dns-msg'));
    await emit('netInfo', { adapter: { ...adapter, dhcp: true }, checks, undo: null }); await sleep(150);
    await sent(); await ev(`document.getElementById('net-renew').click()`); await sleep(120);
    const r1 = await sent();
    check(!r1.some((m) => m.cmd === 'netRenew') && (await txt('#net-renew')).includes('Seguro'), 'primer clic en «Renovar IP» solo pide confirmar', JSON.stringify(r1));
    await ev(`document.getElementById('net-renew').click()`); await sleep(120);
    check((await sent()).some((m) => m.cmd === 'netRenew'), 'confirmado: manda netRenew');
    await sleep(300);
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, dialog:not(#ask), .modal, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`);
    fs.writeFileSync(path.join(outDir, 'red-herramientas.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    // todo bien: una sola línea, sin botones
    await emit('netInfo', { adapter, checks: [{ id: 'autotune', level: 'ok', title: 'Ajuste automático de TCP', detail: 'Normal, como viene en Windows.', fix: null }, { id: 'ipv6', level: 'ok', title: 'IPv6', detail: 'Como viene en Windows.', fix: null }, { id: 'nagle', level: 'ok', title: 'Acuse TCP inmediato (TcpAckFrequency)', detail: 'Como viene en Windows.', fix: null }], undo: null });
    await sleep(150);
    check(await ev(`document.querySelectorAll('#net-checks li').length`) === 2 && await ev(`document.querySelectorAll('#net-checks button').length`) === 0 && (await txt('#net-checks')).includes('Nada que arreglar'), 'con todo como viene en Windows: «nada que arreglar», una línea y ningún botón', await txt('#net-checks'));
    // idioma: la pestaña se traduce
    await ev(`document.getElementById('net-technical').open = false; document.getElementById('net-safety').open = false; document.getElementById('view-net').scrollIntoView(); window.scrollTo(0,0)`); await sleep(150);
    fs.writeFileSync(path.join(outDir, 'red-final.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    fs.writeFileSync(path.join(outDir, 'red-texto.txt'), await ev(`document.getElementById('view-net').innerText`));   // lo que se lee en Red, para contar texto
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-net.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
