// Uso: node tools/ui-drv-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de la sección Drivers: al entrar compara sola con la
// web (solo la versión), instalar pasa por lista previa → descarga → firma → punto de restauración → instalador, y la interfaz
// manda solo el id (nunca una URL). No descarga ni instala nada.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9361;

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
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    await ev(`(() => { const b = document.getElementById('tour-skip'); if (b && b.getClientRects().length) b.click(); })()`); await sleep(200);
    const it = (o) => ({ id: 'nvidia-gpu', brand: 'nvidia', kind: 'gpu', name: 'NVIDIA GeForce RTX 4070 Ti SUPER', installed: '621.01', installedDate: '2026-10-19',
      latest: null, latestDate: null, size: null, state: 'idle', note: '', canInstall: false, ...o });
    const local = { items: [it({}), it({ id: 'amd-chipset', brand: 'amd', kind: 'chipset', name: 'Chipset AMD B650', installed: null, installedDate: '2024-12-26',
      note: 'No tienes el paquete de chipset de AMD; tus drivers de chipset son los de Windows.' })], checked: false, checkedAt: null, busy: false };
    const checked = { items: [
      it({ latest: '621.14', latestDate: '2026-11-04', size: '1.04 GB', state: 'new', canInstall: true, note: 'Hay un driver Game Ready más nuevo (WHQL) en la web de NVIDIA.' }),
      it({ id: 'amd-gpu', brand: 'amd', name: 'AMD Radeon(TM) Graphics', installed: '26.10.1', installedDate: '2026-10-20', latest: '26.10.1', latestDate: '2026-10-20', size: '46 MB', state: 'ok', note: 'Tienes la versión recomendada de este mes o una más nueva.' }),
      it({ id: 'amd-chipset', brand: 'amd', kind: 'chipset', name: 'Chipset AMD B650', installed: null, installedDate: '2024-12-26', latest: '8.09.28.1124', latestDate: '2026-10-21', size: '79 MB', state: 'new', canInstall: true,
        note: 'No tienes el paquete de chipset de AMD; tus drivers de chipset son los de Windows. El paquete de AMD trae los suyos y sus planes de energía.' }),
    ], checked: true, checkedAt: '13:10', busy: false };
    const buttons = (sel) => ev(`[...document.querySelectorAll(${JSON.stringify(sel + ' button')})].filter((b) => b.getClientRects().length).map((b) => b.textContent + (b.disabled ? '(off)' : ''))`);
    await sent();
    check(await ev(`!!document.querySelector('.nav[data-view="drivers"]') && document.querySelector('.nav[data-view="drivers"]').textContent.trim() === 'Drivers'`), 'hay una sección «Drivers» en el menú');
    await ev(`document.querySelector('.nav[data-view="drivers"]').click()`); await sleep(150);
    let s = await sent();
    check(await visible('#view-drivers') && (await txt('#view-drivers h1')) === 'Drivers', 'la sección Drivers se abre');
    check(s.filter((m) => m.cmd.startsWith('drv')).map((m) => m.cmd).join() === 'drvList,drvCheck', 'al entrar lee lo instalado y compara solo con la web, sin pulsar nada', JSON.stringify(s));
    check(!(await visible('#dv-check')), 'mientras compara por primera vez no hay botón que pulsar');
    // mientras compara: la animación de la gráfica dentro del panel de arriba (no tapa la lista)
    const an = await ev(`(() => { const a = document.getElementById('dv-sum-art'); const svg = a.querySelector('svg.dc'); if (!svg) return null; const r = svg.getBoundingClientRect();
      return { fans: a.querySelectorAll('.dc-fan').length, pins: a.querySelectorAll('.dc-pin').length, box: !!a.querySelector('.dc-box'), pkts: a.querySelectorAll('.dc-pkt').length,
        spin: [...a.querySelectorAll('.dc-fan > animateTransform')].map((x) => x.getAttribute('from')).join(), w: Math.round(r.width), nums: /\d/.test(svg.textContent),
        title: document.getElementById('dv-sum-title').textContent, sub: document.getElementById('dv-result').textContent, bar: !document.getElementById('dv-sum-bar').hidden,
        tone: document.getElementById('dv-sum').dataset.tone, overlay: !!document.querySelector('#view-drivers .scan') }; })()`);
    check(!!an && an.fans === 2 && an.pins === 18 && an.pkts === 3 && an.box && an.spin === '0 43 64,0 82 64' && an.w === 132 && !an.nums && an.bar && !an.overlay,
      'al entrar sale la animación de drivers en el panel (gráfica, 2 ventiladores girando, contactos, paquete bajando y barra)', JSON.stringify(an));
    check(!!an && an.title === 'Comprobando con NVIDIA y AMD…' && an.sub === '' && an.tone === 'busy', 'mientras compara, el panel solo lleva el título (sin texto de relleno)', an && `${an.title} | ${an.sub}`);
    check(await ev(`document.getElementById('view-drivers').getAttribute('aria-busy') === 'true'`), 'la sección queda marcada ocupada mientras compara');
    await emit('drivers', local); await sleep(150);
    check(await ev(`document.querySelectorAll('#dv-list .dv-item').length`) === 2, 'una fila por driver');
    const card = await txt('#dv-nvidia-gpu');
    check(/NVIDIA · Gráfica/.test(card) && card.includes('RTX 4070 Ti SUPER') && /Tienes621\.01/.test(card) && !/Pulsa|Hay una más nueva|Al día/.test(card) && !(await ev(`!!document.querySelector('#dv-nvidia-gpu .dv-badge')`)),
      'lo instalado sale enseguida; lo publicado en espera, sin etiqueta de estado ni «Pulsa…»', card.slice(0, 200));
    check(await ev(`!!document.querySelector('#dv-nvidia-gpu .dv-pub .dv-skel')`) && await ev(`!!document.querySelector('#dv-sum-art svg.dc')`), 'mientras compara: lo publicado en gris animado y la animación sigue');
    check(/Drivers de Windows/.test(await txt('#dv-amd-chipset')), 'chipset sin paquete de AMD: «Drivers de Windows»');
    check(!(await ev(`!!document.querySelector('[id^="dv-go-"], [id^="dv-find-"]')`)) && (await buttons('#dv-list')).length === 0, 'mientras compara no hay botones en las filas (ni «Buscar actualización» repetido)');
    check(!/Windows Update|Solo se conecta/.test(await txt('#view-drivers')) && !(await ev(`!!document.querySelector('#view-drivers .dv-other, #view-drivers .dv-src, #dv-wu')`)),
      'Drivers solo enseña el panel y la lista: Windows Update está en Ayuda');
    check(/Al abrir la sección pregunta la última versión/.test(await txt('#hp-drivers')) && /Windows Update/.test(await txt('#hp-drivers')), 'Ayuda › Drivers explica cuándo se conecta y lo de Windows Update');
    await sent(); await ev(`document.getElementById('hp-wu').click()`);
    check(JSON.stringify(await sent()) === JSON.stringify([{ cmd: 'sugOpen', key: 'wu-drivers' }]), 'el botón de Windows Update de Ayuda solo abre la página fija');
    check(!(await ev(`!!document.getElementById('bi-drv')`)), 'la BIOS ya no tiene tarjeta de drivers');
    await ev(`document.querySelector('.nav[data-view="drivers"]').click()`); await sleep(150);
    const logos = await ev(`[...document.querySelectorAll('#dv-list .dv-item')].map((li) => { const s = li.querySelector('img.dv-logo'); const r = s && s.getBoundingClientRect();
      return { id: li.id, logo: s ? s.getAttribute('class') : '', w: r ? Math.round(r.width) : 0, d: s ? s.naturalWidth : 0, src: s ? s.getAttribute('src') : '' }; })`);
    check(logos.length > 0 && logos.every((x) => x.w === 44 && x.d > 0 && (x.id.includes('nvidia') ? /dv-logo-nvidia/.test(x.logo) && x.src === 'marcas/nvidia.svg' : /dv-logo-amd/.test(x.logo) && x.src === 'marcas/amd.svg')),
      'cada gráfica y el chipset llevan el logo de su marca (vectorial, dentro de la app)', JSON.stringify(logos));
    check((await sent()).filter((m) => m.cmd.startsWith('drv')).length === 0, 'volver a la sección mientras compara no repite la consulta');
    await sleep(500);
    fs.writeFileSync(path.join(outDir, 'drivers-buscando.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await emit('drivers', checked); await sleep(1500);
    check(!(await ev(`!!document.querySelector('#dv-sum-art svg')`)) && (await txt('#dv-sum-title')) === 'Hay 2 actualizaciones disponibles' && await ev(`document.getElementById('dv-sum').dataset.tone === 'new'`),
      'al llegar la respuesta se quita la animación y el panel dice cuántas hay', await txt('#dv-sum-title'));
    check(await visible('#dv-check') && (await txt('#dv-check')) === 'Comprobar de nuevo' && !(await ev(`document.getElementById('dv-check').disabled`)) && /13:10/.test(await txt('#dv-result')),
      'un solo botón arriba, «Comprobar de nuevo», con la hora de la comprobación');
    check((await ev(`[...document.querySelectorAll('#view-drivers button')].filter((b) => b.getClientRects().length && /^Buscar|^Comprobar/.test(b.textContent)).length`)) === 1, 'no hay botones de buscar repetidos por fila');
    await ev(`document.getElementById('dv-check').click()`); await sleep(100);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'drvCheck' && await ev(`!!document.querySelector('#dv-sum-art svg.dc')`) && await ev(`document.getElementById('dv-check').disabled`),
      '«Comprobar de nuevo» manda drvCheck, vuelve la animación y queda ocupado', JSON.stringify(s));
    await emit('error', { message: 'sin red' }); await sleep(200);
    check(!(await ev(`!!document.querySelector('#dv-sum-art svg')`)) && (await txt('#dv-sum-title')) === 'No se pudo comprobar' && !(await ev(`document.getElementById('dv-check').disabled`)),
      'si falla: sin animación, lo dice y se puede reintentar');
    await ev(`document.getElementById('dv-check').click()`); await sleep(100); await sent();
    await emit('drivers', checked); await sleep(1700);
    check(!(await ev(`document.getElementById('dv-check').disabled`)) && /13:10/.test(await txt('#dv-result')), 'al responder se libera el botón y dice la hora');
    const nv = await txt('#dv-nvidia-gpu');
    check(!/Hay una más nueva/.test(nv) && /Publicado por NVIDIA621\.14/.test(nv) && /Tienes621\.01/.test(nv), 'NVIDIA: lo tuyo y lo publicado; sin etiqueta repetida junto a «Actualizar»', nv.slice(0, 220));
    check(await ev(`getComputedStyle(document.querySelector('#dv-nvidia-gpu .dv-pub b')).color !== getComputedStyle(document.querySelector('#dv-nvidia-gpu .dv-mine b')).color`), 'la versión nueva va resaltada frente a la tuya');
    check((await buttons('#dv-nvidia-gpu')).join('|') === 'Actualizar' && await ev(`document.getElementById('dv-go-nvidia-gpu').getAttribute('aria-label')`) === 'Actualizar a 621.14', 'NVIDIA más nueva: «Actualizar» (la versión va en su columna), sin mandar a la web', (await buttons('#dv-nvidia-gpu')).join('|'));
    check(await ev(`[...document.querySelectorAll('#dv-list .dv-item')].map((li) => li.id).join()`) === 'dv-nvidia-gpu,dv-amd-chipset,dv-amd-gpu', 'lo que tiene actualización va primero');
    check((await buttons('#dv-amd-gpu')).length === 0 && /Al día/.test(await txt('#dv-amd-gpu')), 'al día: sin botones');
    check(await ev(`document.querySelector('#dv-nvidia-gpu .dv-pub').getBoundingClientRect().left === document.querySelector('#dv-amd-chipset .dv-pub').getBoundingClientRect().left`)
      && await ev(`document.querySelector('#dv-nvidia-gpu .dv-mine').getBoundingClientRect().left === document.querySelector('#dv-amd-gpu .dv-mine').getBoundingClientRect().left`), 'columnas «Tienes» y «Publicado por» alineadas entre filas');
    check(await ev(`!document.querySelector('#dv-nvidia-gpu .dv-badge') && !!document.getElementById('dv-go-nvidia-gpu') && !!document.querySelector('#dv-amd-gpu .dv-b-ok')`), 'una sola señal de estado por fila: el botón si se puede actualizar, la etiqueta si no');
    // todo al día: el panel lo dice en verde
    await ev(`document.getElementById('dv-check').click()`); await sleep(50); await sent();
    await emit('drivers', { ...checked, items: [checked.items[1]] }); await sleep(1700);
    check((await txt('#dv-sum-title')) === 'Todo al día' && await ev(`document.getElementById('dv-sum').dataset.tone === 'ok'`), 'si nada es más nuevo: «Todo al día»');
    await ev(`document.getElementById('dv-check').click()`); await sleep(50); await sent();
    await emit('drivers', checked); await sleep(1700);
    fs.writeFileSync(path.join(outDir, 'drivers.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    // instalar: primero la lista previa, sin mandar nada
    await ev(`document.getElementById('dv-go-nvidia-gpu').click()`); await sleep(150);
    s = await sent();
    const steps = await ev(`[...document.querySelectorAll('#dv-steps li')].map((l) => l.textContent)`);
    check(await ev(`!!document.getElementById('dv-dialog')?.open`) && s.length === 0, 'instalar abre la lista previa y no manda nada', JSON.stringify(s));
    check(steps.length === 4 && /web de NVIDIA \(1\.04 GB\)/.test(steps[0]) && /firmado por NVIDIA Corporation/.test(steps[1]) && /punto de restauración/.test(steps[2]) && /por detrás, sin pantallas/.test(steps[3]),
      'la lista: descargar (tamaño), firma de NVIDIA, punto de restauración e instalación por detrás', JSON.stringify(steps));
    // la única pregunta de NVIDIA: con la App o solo el driver, con «con la App» marcada de salida
    const modes = await ev(`[...document.querySelectorAll('input[name="dv-mode"]')].map((m) => m.value + ':' + m.checked).join()`);
    check(modes === 'app:true,driver:false', 'NVIDIA pregunta una sola cosa: con la NVIDIA App (de salida) o solo el driver', modes);
    const picks = await ev(`[...document.querySelectorAll('.dv-pick-t')].map((n) => n.textContent).join(' | ')`);
    check(picks === 'El driver y la NVIDIA App | Solo el driver', 'las dos opciones se leen claras', picks);
    check(await ev(`!/Express|carpeta|extracc/i.test(document.querySelector('.dv-pick').textContent)`),
      'no se le pregunta nada más: ni Express ni carpeta donde descomprimir');
    fs.writeFileSync(path.join(outDir, 'drivers-pregunta.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check(/Cierra tus juegos/.test(await txt('#dv-dialog')), 'en gráfica avisa de cerrar los juegos');
    await ev(`[...document.querySelectorAll('#dv-dialog button')].find((b) => b.textContent === 'Cancelar').click()`); await sleep(100);
    check(!(await ev(`!!document.getElementById('dv-dialog')`)) && (await sent()).length === 0, '«Cancelar» cierra sin mandar nada');
    // AMD: igual de automático, y sin preguntas que AMD no deje cumplir por línea de comandos
    await ev(`document.getElementById('dv-go-amd-chipset').click()`); await sleep(120);
    const amdSteps = await ev(`[...document.querySelectorAll('#dv-steps li')].map((l) => l.textContent)`);
    check(/por detrás, sin pantallas/.test(amdSteps[3]), 'el chipset de AMD también se instala por detrás', JSON.stringify(amdSteps[3]));
    check(!(await ev(`!!document.querySelector('.dv-pick')`)), 'en AMD no se pregunta nada: va directo');
    await ev(`[...document.querySelectorAll('#dv-dialog button')].find((b) => b.textContent === 'Cancelar').click()`); await sleep(100);
    await ev(`document.getElementById('dv-go-nvidia-gpu').click()`); await sleep(100);
    await ev(`document.getElementById('dv-dialog-go').click()`); await sleep(100);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'drvGet' && s[0].id === 'nvidia-gpu' && Object.keys(s[0]).join() === 'cmd,id', 'confirmar manda drvGet solo con el id (sin URL)', JSON.stringify(s));
    check((await buttons('#dv-amd-chipset')).some((b) => b === 'Actualizar(off)'), 'mientras tanto no se puede instalar otro');
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'download', done: 524288000, total: 1116691496, ok: true, message: '' }); await sleep(100);
    check(/Descargando… 500 de 1065 MB/.test(await txt('#dv-prog-nvidia-gpu')) && await ev(`parseFloat(document.querySelector('#dv-prog-nvidia-gpu .meter i').style.width) > 46`), 'progreso en MB con barra', await txt('#dv-prog-nvidia-gpu'));
    await ev(`[...document.querySelectorAll('#dv-prog-nvidia-gpu button')].find((b) => b.textContent === 'Cancelar').click()`); await sleep(50);
    check(JSON.stringify(await sent()) === '[{"cmd":"drvCancel"}]', 'cancelar la descarga manda drvCancel');
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'ready', done: 0, total: 0, ok: true, message: 'Descargado y firmado por NVIDIA Corporation.' }); await sleep(100);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'drvRestorePoint' && s[0].id === 'nvidia-gpu', 'con la firma comprobada pide el punto de restauración (y nada más)', JSON.stringify(s));
    await emit('drvRp', { id: 'nvidia-gpu', ok: false, off: true, message: 'La protección del sistema está apagada en C: por una directiva de este equipo (trabajo o escuela). Vigia no la cambia.' }); await sleep(100);
    s = await sent();
    check(s.length === 0 && /directiva de este equipo.*Sin punto de restauración no se instala\./.test(await txt('#dv-prog-nvidia-gpu')) && !/Configurar/.test(await txt('#dv-prog-nvidia-gpu'))
      && await ev(`!!document.querySelector('#dv-prog-nvidia-gpu .dv-msg.bad')`), 'protección que Vigia no pudo activar: no se abre el instalador, dice el motivo y no manda al usuario a Configurar', JSON.stringify(s));
    check(!(await buttons('#dv-amd-chipset')).some((b) => b.endsWith('(off)')), 'al terminar se puede volver a instalar');
    await emit('drvRp', { id: 'nvidia-gpu', ok: false, off: false, message: 'Windows no dejó crear el punto.' }); await sleep(100);
    check((await sent()).length === 0 && /Windows no dejó crear el punto\.Sin punto de restauración no se instala\./.test(await txt('#dv-prog-nvidia-gpu')), 'fallo del punto: motivo + «no se instala»', await txt('#dv-prog-nvidia-gpu'));
    await emit('drvRp', { id: 'nvidia-gpu', ok: true, off: false, enabled: true, message: '' }); await sleep(100);
    check(/Protección del sistema activada en C:\.Punto de restauración creado\./.test(await txt('#dv-prog-nvidia-gpu')) && !(await ev(`!!document.querySelector('#dv-prog-nvidia-gpu .bad')`)),
      'si Vigia activó la protección sola, lo dice y sigue', await txt('#dv-prog-nvidia-gpu'));
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'drvLaunch' && s[0].id === 'nvidia-gpu' && s[0].mode === 'app' && Object.keys(s[0]).join() === 'cmd,id,mode',
      'con punto de restauración se instala: el id y lo que eligió el usuario, nada más', JSON.stringify(s));
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'launched', done: 0, total: 0, ok: true, message: 'Instalando… termina los pasos en la ventana del instalador; Vigia te avisa al acabar.' }); await sleep(100);
    check(/Instalando…/.test(await txt('#dv-prog-nvidia-gpu')) && !(await ev(`!!document.querySelector('#dv-prog-nvidia-gpu .bad')`))
      && (await buttons('#dv-amd-chipset')).some((b) => b.endsWith('(off)')), 'instalando: lo dice en la tarjeta y no deja empezar otro');
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'done', done: 0, total: 0, ok: true, message: 'Actualizado: ahora tienes 621.14. Si lo pidió, reinicia el PC.' }); await sleep(100);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'drvList' && /ahora tienes 621\.14/.test(await txt('#dv-prog-nvidia-gpu')), 'al terminar: «ahora tienes …» y relee lo instalado (sin red)', JSON.stringify(s));
    await emit('drivers', checked); await sleep(150);
    check(/ahora tienes 621\.14/.test(await txt('#dv-prog-nvidia-gpu')) && !(await buttons('#dv-amd-chipset')).some((b) => b.endsWith('(off)')), 'el aviso sigue tras releer y se puede instalar otro');
    // mientras el instalador sigue trabajando: aviso de que tarda, y la tarjeta no da nada por terminado
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'launched', done: 0, total: 0, ok: false, message: 'Sigue instalando. Puede tardar unos minutos y la pantalla parpadear; no apagues el PC.' }); await sleep(100);
    check((await sent()).length === 0 && /Sigue instalando/.test(await txt('#dv-prog-nvidia-gpu')) && !(await ev(`!!document.querySelector('#dv-prog-nvidia-gpu .dv-msg.bad')`)),
      'mientras instala: avisa de que tarda, sin pintarlo de rojo ni releer');
    await emit('drvProgress', { id: 'nvidia-gpu', stage: 'done', done: 0, total: 0, ok: false, message: 'El instalador terminó sin cambiar la versión. Vuelve a pulsar «Actualizar» si quieres intentarlo otra vez.' }); await sleep(100);
    check((await sent()).length === 0 && await ev(`!!document.querySelector('#dv-prog-nvidia-gpu .dv-msg.bad')`), 'sin cambio de versión: lo avisa y no relee');
    await emit('drvProgress', { id: 'amd-chipset', stage: 'error', done: 0, total: 0, ok: false, message: 'El archivo no está firmado por Advanced Micro Devices (firmante: Otro). Se borró y no se instala.' }); await sleep(100);
    check(await ev(`!!document.querySelector('#dv-prog-amd-chipset .dv-msg.bad')`) && /no está firmado/.test(await txt('#dv-prog-amd-chipset')), 'firma mala: error en rojo');
    await ev(`document.getElementById('dv-go-amd-chipset').click()`); await sleep(100);
    check(/Advanced Micro Devices\. Si no/.test(await txt('#dv-dialog')) && !/Cierra tus juegos/.test(await txt('#dv-dialog')) && /reiniciar/.test(await txt('#dv-dialog')), 'chipset: firma de AMD y aviso de reinicio');
    await ev(`document.getElementById('dv-dialog').close(); document.getElementById('dv-dialog').remove()`);
    await sent();
    await emit('drivers', { items: [], checked: false, checkedAt: null, busy: false }); await sleep(100);
    check(/No hay gráfica NVIDIA o AMD/.test(await txt('#dv-sum')), 'sin gráfica NVIDIA/AMD ni chipset AMD: lo dice');
    await emit('drivers', checked); await ev(`window.vigiaI18n.set('en')`); await sleep(300);
    const en = await txt('#view-drivers');
    check(/Check again/.test(en) && /2 updates available/.test(en) && /Update/.test(en) && /You have/.test(en) && !/Actualizar a|Tienes|Hay una más nueva|Comprobar de nuevo|actualizaciones disponibles/.test(en), 'en inglés, traducida', en.slice(0, 220));
    await ev(`window.vigiaI18n.set('es')`); await sleep(200);
    await cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    check(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'a 900 px no se sale de lado');
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-drv.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
