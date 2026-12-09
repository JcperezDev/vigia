// Uso: node tools/ui-bios-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de la sección BIOS: entrada con «Iniciar»,
// «Escaneando hardware…», la pregunta «¿Quieres configurar la BIOS?» y qué manda cada botón. No toca Windows ni la BIOS.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9358;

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
    const bios = (uefi, n) => ({ fw: { board: 'ASUS PRIME B550M-A', version: '3607', date: '2024-03-01', uefi, supportUrl: 'https://example.invalid/placa' },
      checks: [
        { level: 'ok', title: 'Arranque seguro encendido', detail: 'Secure Boot está activo.', how: null },
        ...(n > 0 ? [{ level: 'warn', title: 'La RAM va a su velocidad base', detail: 'La memoria corre a 2133 MT/s y admite 3200.', how: 'BIOS › AI Tweaker › perfil de memoria' }] : []),
        ...(n > 1 ? [{ level: 'warn', title: 'Resizable BAR apagado', detail: 'La gráfica lo admite.', how: 'BIOS › Advanced › PCI Subsystem' }] : []),
      ] });
    // antes de entrar: una lectura que llega de otra parte de la app no pinta la sección
    await emit('bios', bios(true, 2)); await sleep(150);
    check(await ev(`document.getElementById('bi-fw').hidden && document.getElementById('bi-reload').hidden`), 'una lectura que llega sin haber entrado no pinta la sección');
    await sent();
    await ev(`document.querySelector('.nav[data-view="bios"]').click()`); await sleep(300);
    let s = await sent();
    check(await visible('#view-bios'), 'la sección BIOS se abre');
    check(s.filter((m) => m.cmd === 'biosGet').length === 1, 'entrar a la sección pide la lectura sola, una vez', JSON.stringify(s));
    check(!s.some((m) => /^bios(Apply|Undo|Reboot)$/.test(m.cmd)), 'entrar solo lee: no guarda, no deshace y no reinicia', JSON.stringify(s));
    check(!(await ev(`!!document.getElementById('bi-start') || !!document.getElementById('bi-go')`)), 'ya no hay pantalla de entrada ni botón «Leer mi BIOS»');
    check(!(await visible('#bi-fw')) && !(await visible('#bi-ask')) && await ev(`document.getElementById('bi-reload').disabled`), 'mientras lee no se ven resultados ni pregunta, y «Analizar» está ocupado');
    check(await ev(`!!document.querySelector('#view-bios .scan') && document.querySelector('#view-bios .scan strong').textContent === 'Leyendo tu BIOS…' && document.querySelectorAll('#view-bios .scan svg.bc .bc-pin').length === 24 && document.querySelectorAll('#view-bios .scan .sub').length === 0`), 'animación BIOS con título y sin subtítulos de ruido', await ev(`(document.querySelector('#view-bios .scan strong') || {}).textContent || 'no hay'`));
    fs.writeFileSync(path.join(outDir, 'bios-escaneando.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await emit('bios', bios(true, 2)); await sleep(1400);
    check(!(await ev(`!!document.querySelector('#view-bios .scan:not(.out)')`)), 'al llegar la lectura se quita la animación');
    check(await visible('#bi-ask') && (await txt('#bi-ask h2')) === '¿Quieres configurar la BIOS?', 'después sale «¿Quieres configurar la BIOS?»');
    check(/Hay 2 cosas/.test(await txt('#bi-ask')) && /no está en el catálogo/.test(await txt('#bi-ask')), 'sin catálogo orienta para cambiar a mano', await txt('#bi-ask p'));
    const btns = await ev(`[...document.querySelectorAll('#bi-ask-go button')].map((b) => b.textContent).join(' | ')`);
    check(btns === 'Sí, reiniciar y entrar | Ahora no', 'botones «Sí, reiniciar y entrar» y «Ahora no»', btns);
    check(!(await ev(`[...document.querySelectorAll('#bi-fw button')].some((b) => /Reiniciar y entrar/.test(b.textContent))`)), 'mientras está la pregunta no se repite el botón de reiniciar abajo');
    // Arriba solo lo que pide atención; lo que está bien se resume en una línea plegada que se puede abrir.
    const cks = await ev(`JSON.stringify({ arriba: document.querySelectorAll('#bi-list li').length, plegadas: document.querySelectorAll('#bi-ok .findings li').length, abierto: document.getElementById('bi-ok').open, resumen: (document.querySelector('#bi-ok .bi-ok-n') || {}).textContent || '' })`);
    const ck = JSON.parse(cks);
    const yaEnMax = await ev(`JSON.stringify([...document.querySelectorAll('#bi-max .bm-item strong, #bi-max strong')].map(e => e.textContent))`);
    check(ck.arriba + ck.plegadas === 3 || /Resizable BAR/.test(yaEnMax), 'no se pierde ninguna comprobación: o está abajo o ya sale arriba', cks + ' ' + yaEnMax);
    check(ck.arriba === 3 - ck.plegadas && !ck.abierto, 'lo que ya está bien no ocupa la pantalla: va plegado', cks);
    check(ck.plegadas === 0 || /comprobaci/.test(ck.resumen), 'el plegado dice cuántas comprobaciones están bien', cks);
    fs.writeFileSync(path.join(outDir, 'bios-pregunta.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.querySelector('#bi-ask-go .btn.primary').click()`); await sleep(100);
    s = await sent();
    check(!s.some((m) => m.cmd === 'biosReboot'), 'el primer clic en «Sí» no reinicia: pide confirmar', JSON.stringify(s));
    check(/Seguro/.test(await txt('#bi-ask-go .btn.primary')), 'el botón pasa a «¿Seguro?…»', await txt('#bi-ask-go .btn.primary'));
    await ev(`document.querySelector('#bi-ask-go .btn.primary').click()`); await sleep(100);
    s = await sent();
    check(s.filter((m) => m.cmd === 'biosReboot').length === 1, 'el segundo clic manda reiniciar a la BIOS (una vez)', JSON.stringify(s));
    check(!s.some((m) => /^bios(Set|Write|Apply)/.test(m.cmd)), 'nada intenta escribir en la BIOS');
    // «Ahora no»: se va la pregunta y el reinicio queda abajo, con los datos
    await emit('bios', bios(true, 2)); await sleep(150);
    await ev(`[...document.querySelectorAll('#bi-ask-go button')].find((b) => b.textContent === 'Ahora no').click()`); await sleep(100);
    check(!(await visible('#bi-ask')), '«Ahora no» quita la pregunta');
    await ev(`document.getElementById('bi-reload').click()`); await sleep(100); await sent();
    await emit('bios', bios(true, 2)); await sleep(1300);
    check(!(await visible('#bi-ask')), 'tras «Ahora no», volver a analizar no la saca otra vez');
    check(await ev(`[...document.querySelectorAll('#bi-fw button')].some((b) => b.textContent === 'Reiniciar y entrar a la BIOS')`), 'sin la pregunta, «Reiniciar y entrar a la BIOS» queda junto a los datos');
    // sin nada que cambiar no se pregunta; con Legacy no se ofrece reiniciar a la BIOS
    await emit('bios', bios(true, 0)); await sleep(150);
    check(!(await visible('#bi-ask')), 'si no hay nada que cambiar, no pregunta');
    // Placa fuera del catálogo (A520M de un amigo, AMD, BitLocker apagado): guía de dónde se cambia y sin aviso ámbar.
    const guide = ['AMD: Re-Size BAR y Above 4G Decoding se cambian en PCI Subsystem Settings; el perfil de la RAM (A-XMP, DOCP o EXPO, según la placa), en el menú de overclock. Sin catálogo de tu placa no se conoce su valor real: revisa la BIOS antes de decidir. El perfil de la RAM puede dar inestabilidad. No se aplican solos.'];
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup: { available: false, writable: false, token: null, bitLocker: 'off',
      message: 'Tu placa/BIOS no está en el catálogo: solo puedo decirte dónde se cambia.', settings: [], backups: [], guidance: guide } }); await sleep(250);
    { const t = await txt('#bi-setup');
      check(guide.every((g) => t.includes(g)), 'fuera del catálogo con AMD se ve la guía de dónde se cambia', t.slice(0, 160));
      check(/BitLocker no está activo en C:/.test(t) && !/No se pudo comprobar BitLocker/.test(t) && !(await ev(`!!document.querySelector('#bi-setup .bios-warning')`)), 'BitLocker apagado: dato real, sin aviso ámbar');
      check(!(await ev(`!!document.querySelector('#bi-setup .bios-setting, #bi-setup select')`)), 'fuera del catálogo no hay ajustes ni menús que cambiar'); }
    // Catálogo y variable simulados: esta prueba solo intercambia mensajes con el WebView falso.
    const row = (id, name, kind, editable, reason = '', visible = 'si', recommended = null) => ({ id,
      data: { name, help: 'Ayuda real del catálogo de prueba', form: 'PCIe Subsystem Settings', kind, visible, current: 0 },
      current: 'Disabled', default: 'Disabled', editable, reason, recommended,
      why: 'Permite a la gráfica acceder a más memoria; requiere arranque UEFI.', risk: 'La compatibilidad depende de la placa y la gráfica.',
      choices: [{ value: 0, text: 'Disabled', allowed: true }, { value: 1, text: 'Enabled', allowed: true }, { value: 2, text: 'Oculta', allowed: false }] });
    const setup = { available: true, writable: true, token: 'lectura-prueba', bitLocker: 'on', message: 'Ajustes leídos de tu BIOS.',
      risks: 'El PC puede no arrancar o reiniciarse en bucle hasta borrar la CMOS. Mira el manual para Clear CMOS. EXPO/XMP puede dar inestabilidad. BitLocker puede pedir la clave. Al actualizar la BIOS se pierden los cambios.',
      settings: [row('bar', 'Re-Size BAR Support', 'OneOf', true, '', 'si', 1),
        row('voltage', 'Voltaje', 'Numeric', false, 'Solo lectura: este tipo de ajuste no se puede cambiar desde Vigia.'),
        row('unknown', 'Ajuste desconocido', 'OneOf', false, 'La visibilidad o disponibilidad no está confirmada.', 'desconocido'),
        row('hidden', 'Ajuste oculto', 'OneOf', false, '', 'no'), row('noname', '', 'Numeric', false, '')], backups: [], guidance: [] };
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup }); await sleep(250);
    check(await visible('#bi-setup'), 'se muestra el catálogo con los valores reales simulados');
    check(await ev(`document.getElementById('bi-setup-only').checked && !document.querySelector('[data-bios-id="bar"]').hidden && document.querySelector('[data-bios-id="voltage"]').hidden`), '«Solo los que se pueden cambiar» viene marcado de entrada');
    await ev(`(() => { const c = document.getElementById('bi-setup-only'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
    check(await ev(`document.querySelectorAll('#bi-setup .bios-setting').length === 3 && [...document.querySelectorAll('#bi-setup details')].every(d => !d.open)`), 'formularios colapsados, desconocidos aparte, ocultos fuera de la lista');
    check(await ev(`document.querySelector('[data-bios-id="voltage"] .bs-now').textContent === 'Disabled'
      && document.querySelector('[data-bios-id="bar"] select').selectedOptions[0].textContent === 'Disabled'
      && !/De fábrica/.test(document.getElementById('bi-setup').textContent)`), 'valor actual legible (menú o candado) y «De fábrica» solo si es distinto');
    check(/BitLocker.*ten tu clave a mano/s.test(await txt('#bi-setup')), 'aviso destacado de BitLocker activo');
    check(await ev(`!!document.querySelector('[data-bios-id="bar"] select') && !document.querySelector('[data-bios-id="voltage"] select') && !!document.querySelector('[data-bios-id="voltage"] .bios-readonly')`), 'OneOf editable y Numeric con motivo de solo lectura');
    check(await ev(`document.querySelector('[data-bios-id="bar"] option[value="2"]').disabled`), 'una opción suprimida no se puede elegir');
    check(!(await ev(`!!document.querySelector('[data-bios-id="noname"]')`)), 'los valores internos sin nombre no salen como ajustes');
    check(await ev(`!!document.querySelector('[data-bios-id="voltage"] .bs-info .bs-risk') && !document.querySelector('[data-bios-id="bar"] .bs-info .bs-risk')`), 'sin recomendación, el aviso del ajuste sale en su fila (con recomendación, arriba)');
    check(/^3 ajustes · 1 se puede cambiar desde aquí$/.test(await txt('#bi-setup .bios-count')), 'cuenta cuántos ajustes hay y cuántos se pueden cambiar', await txt('#bi-setup .bios-count'));
    check(/Recomendado para tu CPU.*Re-Size BAR Support.*Disabled.*→.*Enabled.*más memoria/s.test(await txt('#bi-setup-recs'))
      && !!(await ev(`document.getElementById('bi-setup-recs').compareDocumentPosition(document.querySelector('#bi-setup .bs-menus')) & Node.DOCUMENT_POSITION_FOLLOWING`)),
      'las recomendaciones para la CPU salen arriba, a la vista (de qué a qué y por qué)', await txt('#bi-setup-recs'));
    check(await ev(`[...document.querySelectorAll('#bi-setup .bs-menus > details > summary')].map(s => s.textContent).join('|')`) === 'PCIe Subsystem Settings2 ajustes1 cambiable|Visibilidad desconocida · solo lectura1 ajuste',
      'cada menú dice cuántos ajustes tiene', await ev(`[...document.querySelectorAll('#bi-setup .bs-menus > details > summary')].map(s => s.textContent).join('|')`));
    await ev(`(() => { const c = document.getElementById('bi-setup-only'); c.checked = true; c.dispatchEvent(new Event('change')); })()`);
    check(await ev(`!document.querySelector('[data-bios-id="bar"]').hidden && document.querySelector('[data-bios-id="voltage"]').hidden && document.querySelector('[data-bios-id="unknown"]').hidden`), '«Ver solo los que se pueden cambiar» deja solo los editables');
    await ev(`(() => { const c = document.getElementById('bi-setup-only'); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
    await ev(`(() => { const s = document.getElementById('bi-setup-search'); s.value = 'voltaje'; s.dispatchEvent(new Event('input')); })()`);
    check(await visible('[data-bios-id="voltage"]') && !(await visible('[data-bios-id="bar"]')), 'el buscador filtra y abre el formulario con coincidencias');
    fs.writeFileSync(path.join(outDir, 'bios-lista.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`(() => { const s = document.getElementById('bi-setup-search'); s.value = ''; s.dispatchEvent(new Event('input')); })()`);
    check(await ev(`document.querySelectorAll('#bi-setup summary').length === 2 && /Visibilidad desconocida/.test(document.querySelector('#bi-setup').textContent)`), 'visibilidad desconocida marcada en un grupo propio');
    await ev(`(() => { const s = document.querySelector('[data-bios-id="bar"] select'); s.value = '1'; s.dispatchEvent(new Event('change')); document.getElementById('bi-setup-review').click(); })()`);
    check(await visible('#bi-risk-dialog') && /Re-Size BAR Support: Disabled → Enabled/.test(await txt('#bi-risk-list')), 'la lista previa muestra nombre, actual y nuevo exactos');
    check(/compatibilidad depende/.test(await txt('#bi-risk-list .bs-risk')), 'la lista previa repite el aviso de cada ajuste que se cambia');
    check(await visible('#bi-setup-bar') && /^1 cambio sin guardar/.test(await txt('#bi-setup-bar .bs-bar-t')) && await ev(`document.querySelector('[data-bios-id="bar"]').classList.contains('is-changed')`),
      'al elegir algo sale la barra «1 cambio sin guardar» y la fila queda marcada', await txt('#bi-setup-bar'));
    check(/CMOS.*EXPO\/XMP.*BitLocker/s.test(await txt('#bi-risk-dialog')), 'el diálogo explica los riesgos y la clave de recuperación');
    fs.writeFileSync(path.join(outDir, 'bios-riesgos.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await sent();
    await ev(`document.getElementById('bi-risk-apply').click()`);
    check(await ev(`document.getElementById('bi-risk-apply').disabled`) && !(await sent()).some(m => m.cmd === 'biosApply'), 'sin marcar riesgos no se envía una escritura');
    await ev(`document.getElementById('bi-risk-check').click()`);
    check(!(await ev(`document.getElementById('bi-risk-apply').disabled`)), 'la casilla habilita confirmar');
    await ev(`document.getElementById('bi-risk-check').click()`);
    check(await ev(`document.getElementById('bi-risk-apply').disabled`), 'quitar la casilla vuelve a impedir confirmar');
    await ev(`document.getElementById('bi-risk-check').click(); document.getElementById('bi-risk-apply').click()`);
    s = await sent();
    check(s.some(m => m.cmd === 'biosApply' && m.understood === true && m.token === setup.token && JSON.stringify(m.changes) === JSON.stringify([{ id: 'bar', value: 1 }])), 'solo manda los cambios revisados con consentimiento y token');
    check(!s.some(m => /reboot/i.test(m.cmd)), 'guardar no reinicia el equipo');
    await emit('biosSetupDone', { ok: true, message: 'Se aplica en el próximo reinicio.', backup: 'copia-prueba', canRestore: true }); await sleep(100);
    check(/Se aplica en el próximo reinicio/.test(await txt('#bi-setup-result')) && await visible('#bi-setup-restart'), 'confirma el próximo reinicio y ofrece Reiniciar ahora');
    check(!(await sent()).some(m => /reboot/i.test(m.cmd)), 'el resultado no reinicia por su cuenta');
    check(await visible('#bi-reboot-dialog') && /Cambios guardados en tu BIOS.*¿Quieres reiniciar ahora\?/s.test(await txt('#bi-reboot-dialog'))
      && await ev(`document.activeElement.id === 'bi-reboot-later'`), 'al guardar pregunta si reiniciar ya, con «Más tarde» enfocado por defecto');
    fs.writeFileSync(path.join(outDir, 'bios-reiniciar.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.getElementById('bi-reboot-later').click()`); await sleep(80);
    check(!(await visible('#bi-reboot-dialog')) && !(await sent()).some(m => /reboot/i.test(m.cmd)) && /Guardado. Se aplica la próxima vez que reinicies/.test(await txt('#bi-setup-result')) && await visible('#bi-setup-restart'),
      '«Más tarde» cierra sin reiniciar y deja el aviso y el botón de reiniciar');
    await emit('biosSetupDone', { ok: true, message: 'Se aplica en el próximo reinicio.', backup: 'copia-prueba', canRestore: true }); await sleep(100);
    await ev(`document.getElementById('bi-reboot-now').click()`); await sleep(80);
    const rb = await sent();
    check(!(await visible('#bi-reboot-dialog')) && rb.filter(m => m.cmd === 'rebootNow').length === 1 && rb.find(m => m.cmd === 'rebootNow').why === 'bios' && !rb.some(m => m.cmd === 'biosReboot'),
      '«Reiniciar ahora» pide un reinicio normal (no a la BIOS) una sola vez', JSON.stringify(rb));
    await emit('rebootState', { on: true }); await sleep(80);
    check(/Reiniciando en 20 segundos/.test(await txt('#bi-setup-result')) && await visible('#bi-reboot-cancel'), 'muestra la cuenta atrás con «Cancelar reinicio»');
    await ev(`document.getElementById('bi-reboot-cancel').click()`);
    check((await sent()).some(m => m.cmd === 'rebootCancel'), 'cancelar manda rebootCancel');
    await emit('rebootState', { on: false }); await sleep(80);
    check(/Reinicio cancelado\. Los cambios siguen guardados/.test(await txt('#bi-setup-result')) && await visible('#bi-setup-restart'), 'cancelado: los cambios siguen guardados y se puede reiniciar luego');
    await ev(`document.getElementById('bi-setup-recommend').click()`);
    check(await visible('#bi-risk-dialog') && await ev(`document.getElementById('bi-risk-apply').disabled`), 'las recomendaciones AMD pasan por el mismo diálogo con casilla');
    await ev(`document.querySelector('#bi-risk-dialog button').click()`);
    // «Dejarla al máximo»: placa que deja escribir → un botón que manda solo los cambios propuestos, con el mismo diálogo
    const maxItems = [{ id: 'ram', title: 'Perfil de la RAM (EXPO)', state: 'ok', detail: 'Activado: la RAM va a la velocidad de su etiqueta.', where: null, change: null },
      { id: 'rebar', title: 'Resizable BAR', state: 'todo', detail: 'Apagado: la gráfica solo ve 256 MB de su memoria a la vez.', where: null, change: { id: 'bar', value: 1 } },
      { id: 'mcr', title: 'Memory Context Restore', state: 'ok', detail: 'Activado: el PC arranca sin volver a probar la RAM.', where: null, change: null }];
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup, max: maxItems }); await sleep(200);
    check(await visible('#bi-max') && (await txt('#bi-max h2')) === 'Dejarla al máximo' && /sin overclock/.test(await txt('#bi-max .sub')), '«Dejarla al máximo» sale arriba y dice que no es overclock');
    check(await ev(`[...document.querySelectorAll('#bi-max-list li, #bi-max .bi-max-list li')].map(l => l.dataset.id + ':' + l.querySelector('.bi-max-tag').textContent).join(',')`) === 'ram:Ya está,rebar:Falta,mcr:Ya está', 'cada punto dice si ya está o falta');
    check(/Hay 1 cambio que Vigia puede guardar/.test(await txt('#bi-max-sum')) && /PBO.*garantía/s.test(await txt('#bi-max .bi-max-risks')) && /CMOS/.test(await txt('#bi-max .bi-max-risks')), 'resume cuántos cambios y explica los riesgos');
    await sent(); await ev(`document.getElementById('bi-max-go').click()`); await sleep(80);
    check(await visible('#bi-risk-dialog') && (await txt('#bi-risk-dialog h2')) === 'Optimizar' && (await txt('#bi-max-go')) === 'Optimizar' && await ev(`document.getElementById('bi-risk-apply').disabled`)
      && /Re-Size BAR Support: Disabled → Enabled/.test(await txt('#bi-risk-list')), 'el botón abre el diálogo de riesgos con la lista y la casilla sin marcar');
    check(!(await sent()).some(m => m.cmd === 'biosApply'), 'abrir el diálogo no escribe nada');
    await ev(`document.getElementById('bi-risk-check').click(); document.getElementById('bi-risk-apply').click()`);
    s = await sent();
    check(s.filter(m => m.cmd === 'biosApply').length === 1 && JSON.stringify(s.find(m => m.cmd === 'biosApply').changes) === JSON.stringify([{ id: 'bar', value: 1 }]) && s.find(m => m.cmd === 'biosApply').understood === true,
      'con la casilla marcada manda solo el cambio propuesto', JSON.stringify(s));
    fs.writeFileSync(path.join(outDir, 'bios-maximo.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    // placa que no deja escribir (MSI B650): sin botón, con la ruta de cada punto
    const guideItems = [{ id: 'ram', title: 'Perfil de la RAM (EXPO)', state: 'todo', detail: 'Apagado: la RAM va más lenta que su etiqueta.', where: 'Supr al encender, F7, OC → «AMD EXPO»: Profile 1. Guarda con F10.', change: null },
      { id: 'rebar', title: 'Resizable BAR', state: 'ok', detail: 'Activado.', where: null, change: null },
      { id: 'mcr', title: 'Memory Context Restore', state: 'later', detail: 'Primero el perfil de la RAM: después de reiniciar, vuelve aquí.', where: null, change: null }];
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup: { ...setup, writable: false }, max: guideItems }); await sleep(200);
    check(/no deja guardarlos desde Windows/.test(await txt('#bi-max-sum')) && /«Optimizar»/.test(await txt('#bi-max-sum')) && /Supr al encender, F7, OC → «AMD EXPO»: Profile 1/.test(await txt('#bi-max')), 'sin escritura: lo dice y da la ruta exacta');
    // Sin escritura ningún ajuste se puede tocar aquí: el explorador entero se repliega y no deja barra ni casilla.
    const exs = await ev(`JSON.stringify({ hay: !!document.getElementById('bi-setup-explore'), abierto: !!(document.getElementById('bi-setup-explore') || {}).open,
      resumen: ((document.querySelector('#bi-setup-explore > summary') || {}).textContent || ''), filasVisibles: [...document.querySelectorAll('#bi-setup .bios-form')].filter((e) => e.getBoundingClientRect().height > 0).length,
      barra: !!document.getElementById('bi-setup-bar'), casilla: !!document.querySelector('#bi-setup .bs-switch'), buscador: !!document.querySelector('#bi-setup .bs-find, #bi-setup input[type=search]'),
      alto: Math.round(document.getElementById('bi-setup-explore').getBoundingClientRect().height),
      vis: [...document.querySelectorAll('#bi-setup .bios-form')].filter((e) => e.checkVisibility && e.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true, opacityProperty: true })).length })`);
    const ex = JSON.parse(exs);
    check(ex.hay && !ex.abierto, 'sin escritura: los ajustes leídos quedan plegados, no sueltos en la pantalla', exs);
    check(/Ver los \d+ ajustes que leí de tu BIOS|Ver el ajuste que leí de tu BIOS/.test(ex.resumen) && /solo lectura/.test(ex.resumen), 'el plegado dice cuántos ajustes leyó y que es solo lectura', ex.resumen);
    check(!ex.barra && !ex.casilla, 'sin escritura no hay barra de guardar ni casilla de «solo los que se pueden cambiar»', exs);
    check(ex.vis === 0 && ex.alto < 90, 'cerrado no se ve ningún menú: la sección entera ocupa una línea', exs);
    await ev(`document.getElementById('bi-setup-explore').open = true`); await sleep(80);
    const abierto = await ev(`JSON.stringify({ menus: [...document.querySelectorAll('#bi-setup .bios-form')].filter((e) => e.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true })).length, buscador: !!document.querySelector('#bi-setup .bs-tools') })`);
    check(JSON.parse(abierto).menus > 0 && JSON.parse(abierto).buscador, 'al abrirlo están todos los ajustes y el buscador: no se pierde nada', abierto);
    await ev(`document.getElementById('bi-setup-explore').open = false`); await sleep(50);
    // «Optimizar» sin escritura: no escribe nada; junta lo que falta con su ruta y lleva a la BIOS con doble pulsación
    await sent(); await ev(`document.getElementById('bi-max-go').click()`); await sleep(80);
    check((await txt('#bi-max-go')) === 'Optimizar' && await visible('#bi-guide-dialog') && (await txt('#bi-guide-dialog h2')) === 'Optimizar'
      && /no puede guardar estos ajustes desde Windows/.test(await txt('#bi-guide-dialog')) && /OC → «AMD EXPO»: Profile 1/.test(await txt('#bi-guide-dialog'))
      && !/Memory Context Restore|Resizable BAR/.test(await txt('#bi-guide-dialog')), 'sin escritura: «Optimizar» abre la lista de lo que falta, con su ruta y sin lo que ya está');
    fs.writeFileSync(path.join(outDir, 'bios-optimizar-guia.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.getElementById('bi-guide-go').click()`); await sleep(60);
    check(!(await sent()).length && /Seguro/.test(await txt('#bi-guide-go')), 'sin escritura: la primera pulsación de reiniciar solo pregunta');
    await ev(`document.getElementById('bi-guide-go').click()`); await sleep(60);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'biosReboot', 'sin escritura: la segunda pulsación reinicia hacia la BIOS y no manda nada más');
    await ev(`document.getElementById('bi-guide-dialog').querySelector('.ds-act .btn').click()`); await sleep(60);
    check(!(await ev(`!!document.getElementById('bi-guide-dialog')`)), 'sin escritura: «Cerrar» quita el diálogo');
    check(await ev(`document.querySelector('#bi-max li[data-id="mcr"] .bi-max-tag').textContent`) === 'Después', 'MCR espera al perfil de la RAM');
    fs.writeFileSync(path.join(outDir, 'bios-maximo-guia.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup, max: maxItems.map(i => ({ ...i, state: 'ok', change: null })) }); await sleep(150);
    check(/ya está al máximo/.test(await txt('#bi-max-sum')) && !(await ev(`!!document.getElementById('bi-max-go')`)), 'todo puesto: lo dice y no ofrece botón');
    // opcionales de cada marca: se ven con su ruta y su riesgo, sin botón, y no cuentan como pendientes
    const optItems = [...maxItems.map(i => ({ ...i, state: 'ok', change: null })),
      { id: 'latency', title: 'Latency Killer', state: 'opt', detail: 'Según MSI baja la latencia de la memoria. La propia BIOS avisa de que puede restar rendimiento al procesador: mide antes y después.', where: 'Supr al encender, F7, OC → «Latency Killer»: Enabled. Guarda con F10.', change: null }];
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup, max: optItems }); await sleep(150);
    check(await ev(`(() => { const li = document.querySelector('#bi-max-opts li[data-id="latency"]'); return !!li && li.className === 'bi-max-opt' && !li.querySelector('.bi-max-tag') && document.querySelector('#bi-max-opts h3').textContent === 'Opcionales' && /pueden restar estabilidad o rendimiento/.test(document.querySelector('#bi-max-opts .sub').textContent) && !document.querySelector('#bi-max > .bi-max-list li[data-id="latency"]'); })()`)
      && /OC → «Latency Killer»/.test(await txt('#bi-max li[data-id="latency"]')) && /mide antes y después/.test(await txt('#bi-max li[data-id="latency"]')), 'opcional: va aparte bajo «Opcionales», con su ruta y su riesgo, y no entre lo que falta');
    check(/ya está al máximo/.test(await txt('#bi-max-sum')) && /opcionales, cada uno con su riesgo/.test(await txt('#bi-max-sum')), 'opcional: no cuenta como pendiente');
    await sent(); await ev(`document.getElementById('bi-max-go').click()`); await sleep(80);
    check(await visible('#bi-guide-dialog') && /Opcional: pruébalos de uno en uno/.test(await txt('#bi-guide-dialog')) && /OC → «Latency Killer»/.test(await txt('#bi-guide-dialog'))
      && !/Lo que falta/.test(await txt('#bi-guide-dialog')) && !(await sent()).length, 'opcional: «Optimizar» los enseña con su ruta y no escribe nada');
    fs.writeFileSync(path.join(outDir, 'bios-optimizar-opcional.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.getElementById('bi-guide-dialog').querySelector('.ds-act .btn').click()`); await sleep(60);
    // un PC real (AM5 de MSI): tres puestos, uno por guardar y dos opcionales. Lo que falta va arriba; lo opcional, aparte
    const realItems = [{ id: 'ram', title: 'Perfil de la RAM (EXPO)', state: 'ok', detail: 'Activado: la RAM va a la velocidad de su etiqueta.', where: null, change: null },
      { id: 'rebar', title: 'Resizable BAR', state: 'ok', detail: 'Activado.', where: null, change: null },
      { id: 'above4g', title: 'Above 4G Decoding', state: 'ok', detail: 'Activado.', where: null, change: null },
      { id: 'mcr', title: 'Memory Context Restore', state: 'todo', detail: 'No está activado: en cada encendido vuelve a probar la RAM y tarda más en arrancar.', where: null, change: { id: 'bar', value: 1 } },
      optItems[optItems.length - 1],
      { id: 'ramtune', title: 'High-Efficiency Mode', state: 'opt', detail: 'Aprieta los tiempos de la RAM más allá de su perfil. Puede bajar la latencia de la memoria o dejar la RAM inestable: después pasa una prueba de memoria larga y, si falla, déjalo como estaba.', where: 'Supr al encender, F7, OC → «High-Efficiency Mode»: Enabled; si te deja elegir nivel, empieza por el más suave. Guarda con F10.', change: null }];
    await emit('bios', { ...bios(true, 0), amdCpu: true, setup, max: realItems }); await sleep(150);
    check(await ev(`[...document.querySelectorAll('#bi-max > .bi-max-list li')].map(l => l.dataset.id + ':' + l.querySelector('.bi-max-tag').textContent).join(',')`) === 'ram:Ya está,rebar:Ya está,above4g:Ya está,mcr:Falta'
      && await ev(`[...document.querySelectorAll('#bi-max-opts li')].map(l => l.dataset.id).join(',')`) === 'latency,ramtune', 'PC real: lo que falta arriba con su etiqueta y los dos opcionales aparte');
    check(await ev(`document.querySelectorAll('#bi-max li[data-id="rebar"] p').length === 0 && document.querySelectorAll('#bi-max li[data-id="ram"] p').length === 1`), 'PC real: «Ya está» no repite «Activado.»; el que explica algo lo conserva');
    check(/Hay 1 cambio que Vigia puede guardar/.test(await txt('#bi-max-sum')) && await ev(`document.getElementById('bi-max-sum').closest('.bi-max-h') !== null`), 'PC real: el resumen va junto al botón');
    await ev(`document.getElementById('bi-max').scrollIntoView({ block: 'start' })`); await sleep(120);
    fs.writeFileSync(path.join(outDir, 'bios-maximo-opcionales.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await sent(); await ev(`document.getElementById('bi-max-go').click()`); await sleep(80);
    check(await visible('#bi-risk-dialog') && !(await ev(`!!document.getElementById('bi-guide-dialog')`)) && !/Latency Killer|High-Efficiency/.test(await txt('#bi-risk-dialog')) && !(await sent()).length, 'PC real: «Optimizar» propone solo lo que falta; los opcionales no se guardan nunca');
    await ev(`document.querySelector('#bi-risk-dialog button').click()`); await sleep(60);
    await emit('bios', { ...bios(true, 0), setup }); await sleep(120);
    check(!(await visible('#bi-max')), 'sin datos de «máximo» no se pinta el bloque');
    const withBackup = { ...setup, backups: [{ id: '2026-11-04_100000_1234abcd', date: '2026-11-04', changes: [{ id: 'bar', name: 'Re-Size BAR Support', before: 0, after: 1 }] }] };
    await emit('bios', { ...bios(true, 0), setup: withBackup }); await sleep(150);
    await ev(`[...document.querySelectorAll('#bi-setup button')].find(b => b.textContent === 'Volver a como estaba').click()`);
    check(await visible('#bi-risk-dialog') && await ev(`document.getElementById('bi-risk-apply').disabled`), 'deshacer muestra la lista y exige riesgos');
    await sent(); await ev(`document.getElementById('bi-risk-check').click(); document.getElementById('bi-risk-apply').click()`);
    check((await sent()).some(m => m.cmd === 'biosUndo' && m.understood && m.backup === withBackup.backups[0].id), 'deshacer envía solo la copia elegida');
    await emit('biosSetupDone', { ok: false, message: 'La relectura no coincide byte a byte. Puedes intentar Volver a como estaba con la copia.', canRestore: true });
    check(/relectura no coincide/.test(await txt('#bi-setup-result')), 'muestra el fallo de verificación sin prometer éxito');
    check(!(await visible('#bi-reboot-dialog')) && !(await visible('#bi-setup-restart')), 'si falla no pregunta por reiniciar');
    fs.writeFileSync(path.join(outDir, 'bios-escritura.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.querySelector('.nav[data-view="health"]').click()`); await sleep(150); await sent();
    await ev(`document.querySelector('.nav[data-view="bios"]').click()`); await sleep(200);
    check(await visible('#bi-fw') && await visible('#bi-reload') && !(await ev(`!!document.querySelector('#view-bios .scan')`)) && !(await sent()).some((m) => m.cmd === 'biosGet'), 'al volver a la sección siguen los datos y «Analizar», sin leer otra vez', await ev(`JSON.stringify({ fw: !document.getElementById('bi-fw').hidden, re: !document.getElementById('bi-reload').hidden, scan: !!document.querySelector('#view-bios .scan') })`));
    // otra sesión: PC con arranque Legacy (CSM) y una cosa por cambiar
    await cdp('Page.navigate', { url }); await loaded(url);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    await ev(`(() => { const b = document.getElementById('tour-skip'); if (b && b.getClientRects().length) b.click(); })()`); await sleep(200);
    await ev(`document.querySelector('.nav[data-view="bios"]').click()`); await sleep(200);
    await sleep(100); await sent();
    await emit('bios', bios(false, 1)); await sleep(1300);
    check(await visible('#bi-ask') && /Supr o F2/.test(await txt('#bi-ask')) && /Hay 1 cosa/.test(await txt('#bi-ask')), 'en Legacy la pregunta explica cómo entrar', await txt('#bi-ask p'));
    check(await ev(`[...document.querySelectorAll('#bi-ask-go button')].map((b) => b.textContent).join('|')`) === 'Ahora no', 'en Legacy no se ofrece reiniciar a la BIOS, solo «Ahora no»');
    check(!(await ev(`[...document.querySelectorAll('#view-bios button')].some((b) => /Reiniciar y entrar/.test(b.textContent) && b.getClientRects().length)`)), 'en Legacy no hay ningún botón de reinicio a la BIOS');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    check(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'a 900 px no se sale de lado');
    // vista real de la placa (opcional): la lista medida con la sonda, para ver el diseño con 1.965 ajustes de verdad
    const realView = process.env.VIGIA_BIOS_VIEW;
    if (realView && fs.existsSync(realView)) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
      await emit('bios', { ...bios(true, 0), amdCpu: true, setup: JSON.parse(fs.readFileSync(realView, 'utf8')) }); await sleep(600);
      fs.writeFileSync(path.join(outDir, 'bios-real.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await ev(`(() => { const d = document.querySelector('#bi-setup .bs-menus > details'); d.open = true; d.scrollIntoView(); })()`); await sleep(200);
      fs.writeFileSync(path.join(outDir, 'bios-real-menu.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      const rv = JSON.parse(fs.readFileSync(realView, 'utf8')), shown = rv.settings.filter(r => r.data.visible !== 'no').length, can = rv.settings.filter(r => r.editable).length;
      check(await ev(`document.querySelectorAll('#bi-setup .bios-setting').length`) === shown, `vista real: se pintan todos los ajustes que no están ocultos (${shown})`, await ev(`document.querySelectorAll('#bi-setup .bios-setting').length`));
      check(await ev(`document.querySelectorAll('#bi-setup .bios-setting select').length`) === can, `vista real: solo los ${can} cambiables tienen selector`, await ev(`document.querySelectorAll('#bi-setup .bios-setting select').length`));
    }
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-bios.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
