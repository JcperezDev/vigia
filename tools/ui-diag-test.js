// Uso: node tools/ui-diag-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida> [diag.json]
// Diagnóstico en Chrome headless (sin ventana) con un WebView simulado: arriba solo lo que pide atención y una línea
// con lo que está bien; lo informativo, plegado. Los datos salen de una lectura real (--diag) si se pasa diag.json;
// si no, de una copia con la misma forma. No toca Windows: el «backend» es este script.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir, diagFile] = process.argv;
const PORT = 9361;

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
    // datos: los de esta máquina (lectura --diag) o una copia con la misma forma
    const now = Date.now(), iso = (h) => new Date(now - h * 3600000).toISOString();
    let D = diagFile && fs.existsSync(diagFile) ? JSON.parse(fs.readFileSync(diagFile, 'utf8').replace(/^\uFEFF/, '')) : null;
    const real = !!D;
    if (!D) D = {
      diag: { days: 7, ts: now, system: { os: 'Windows 11 Pro', build: '26H2', board: 'Placa', bios: '1.0', uptimeHours: 4.5 }, items: [
        { level: 'ok', title: 'Pantallazos azules', detail: 'Ninguno en los últimos 7 días.', examples: [] },
        { level: 'ok', title: 'Apagados inesperados', detail: 'Ninguno en los últimos 7 días.', examples: [] },
        { level: 'ok', title: 'Errores de hardware (WHEA)', detail: 'Sin errores.', examples: [] },
        { level: 'ok', title: 'Errores de disco', detail: 'Sin errores.', examples: [] },
        { level: 'info', title: 'Servicios y drivers', detail: '19 avisos en los últimos 7 días.', examples: ['a', 'b'] },
        { level: 'ok', title: 'Antivirus', detail: 'Microsoft Defender activo.', examples: [] },
        { level: 'ok', title: 'Reinicio pendiente', detail: 'Nada pendiente.', examples: [] },
        { level: 'ok', title: 'Reloj del sistema', detail: 'Por defecto.', examples: [] } ],
        crashes: [
          { kind: 'Varios programas', app: 'A, B, C', last: iso(2), count: 4, level: 'warn', why: 'Se cerraron a la vez.', fix: 'Mira si pasó algo en el equipo.', hardware: false, tech: [] },
          { kind: 'Se cerró', app: 'A', last: iso(3), count: 2, level: 'info', why: 'x', fix: 'y', hardware: false, tech: ['t'] },
          { kind: 'Se cerró', app: 'B', last: iso(30), count: 1, level: 'info', why: 'x', fix: 'y', hardware: false, tech: [] } ] },
      sec: { running: true, realTime: true, sigAgeDays: 0, sigVersion: '1', canScan: true, needsReboot: false, blocks: [], others: [] },
      pos: [
        { key: 'tamper', level: 'ok', label: 'Protección contra alteraciones', detail: 'Activada.', managed: false, open: 'threat', items: null },
        { key: 'fw1', level: 'ok', label: 'Firewall: red privada', detail: 'Activado.', managed: false, open: 'network', items: null },
        { key: 'fw2', level: 'ok', label: 'Firewall: red pública', detail: 'Activado.', managed: false, open: 'network', items: null },
        { key: 'hvci', level: 'info', label: 'Integridad de memoria', detail: 'Apagada.', managed: false, open: 'device', items: null },
        { key: 'tpm', level: 'info', label: 'TPM', detail: 'Sin permisos.', managed: false, open: 'device', items: null },
        { key: 'mit', level: 'warn', label: 'Protección del procesador (Spectre/Meltdown)', detail: 'Apagada: otro programa la desactivó.', managed: false, open: 'cpumit', items: null } ] };
    // las fechas reales envejecen: se corren para que «hace X horas» siga dentro de los 7 días, igual que el día de la lectura
    const shift = now - new Date(D.diag.ts).getTime();
    D.diag.ts = now; D.diag.crashes.forEach((c) => { c.last = new Date(new Date(c.last).getTime() + shift).toISOString(); });
    const days = D.diag.days, cut = now - days * 86400000;
    const recent = D.diag.crashes.filter((c) => new Date(c.last).getTime() >= cut);
    const hot = recent.filter((c) => c.level === 'warn' || c.level === 'bad');
    const items = D.diag.items.filter((i) => i.title !== 'Antivirus');
    const posHot = D.pos.filter((x) => x.level === 'warn' || x.level === 'bad');
    const want = items.filter((i) => i.level === 'warn' || i.level === 'bad').length + hot.length + posHot.length;
    check(true, `datos: ${real ? 'lectura real de este PC' : 'copia de ejemplo'} (${D.diag.items.length} eventos, ${recent.length} cierres recientes, ${D.pos.length} de seguridad; ${want} piden atención)`);

    await ev(`document.querySelector('.nav[data-view="diag"]').click()`); await sleep(300);
    let s = await sent();
    check(s.some((m) => m.cmd === 'diagRun') && s.some((m) => m.cmd === 'secGet'), 'al entrar lee eventos y seguridad (solo lectura)', JSON.stringify(s));
    check(!s.some((m) => /^sec(Enable|Mit|Scan)$/.test(m.cmd)), 'entrar no cambia nada');
    await emit('diagRun', D.diag); await emit('sec', D.sec); await emit('secPos', D.pos); await sleep(1400);
    const sumT = await txt('#dg-sum .dg-sum-head strong');
    check(sumT === (want ? (want === 1 ? '1 cosa para revisar' : `${want} cosas para revisar`) : 'Todo en orden'), 'arriba, una frase: cuántas cosas piden atención', sumT);
    check(await ev(`document.querySelectorAll('#dg-todo > li').length`) === want && await visible('#dg-todo') === !!want, 'la lista de arriba tiene solo lo que pide atención', String(await ev(`document.querySelectorAll('#dg-todo > li').length`)));
    check(await ev(`[...document.querySelectorAll('#dg-todo > li')].every((l) => /lv-(warn|bad)/.test(l.className))`), 'arriba no hay nada en verde ni informativo');
    if (posHot.some((x) => x.open === 'cpumit')) check(await ev(`[...document.querySelectorAll('#dg-todo button')].some((b) => b.textContent === 'Volver a encenderla')`), 'la protección del procesador apagada sale arriba con «Volver a encenderla»');
    const ok = await ev(`[...document.querySelectorAll('#dg-sum .dg-ok-i')].map((x) => x.textContent)`);
    check(await ev(`!document.querySelector('#dg-sum details.dg-ok').open`) && (await txt('#dg-sum .dg-ok > summary')) === `${ok.length} comprobaciones sin problemas`, 'lo que está bien sale contado en una línea y la lista va plegada', await txt('#dg-sum .dg-ok > summary'));
    check(ok.includes('Pantallazos azules') && ok.includes('Antivirus') && ok.filter((x) => x === 'Antivirus').length === 1, 'lo que está bien va en una línea, el antivirus una sola vez', ok.join(' · '));
    check(!ok.includes('Reinicio pendiente') && !ok.includes('Reloj del sistema') && !ok.some((x) => x.startsWith('Firewall:')) && (!D.pos.some((x) => x.label.startsWith('Firewall')) || ok.includes('Firewall')), 'sin «Reinicio pendiente» ni «Reloj del sistema»; el firewall en una palabra', ok.join(' · '));
    check(await ev(`!document.getElementById('dg-more').open`), '«Más detalles» va plegado al entrar');
    check(await ev(`document.getElementById('dg-more').contains(document.getElementById('sec'))`) && await ev(`document.getElementById('dg-more').contains(document.getElementById('crash-list'))`), 'el antivirus que protege y los cierres sueltos van dentro de «Más detalles»');
    const infoN = items.filter((i) => i.level === 'info').length;
    check(await ev(`document.querySelectorAll('#findings > li').length`) === infoN && await ev(`[...document.querySelectorAll('#findings > li')].every((l) => l.classList.contains('lv-info'))`), 'en «Más detalles», solo los avisos informativos de eventos', String(infoN));
    check(await ev(`document.querySelectorAll('#crash-list > li').length`) === recent.length - hot.length || (!recent.length && (await txt('#crash-list')).includes('Nada se cerró')), 'cierres sueltos de los últimos días, sin los que ya salen arriba');
    check(await ev(`document.querySelectorAll('#secpos .secpos > li').length`) === D.pos.filter((x) => x.level === 'info').length, 'seguridad: abajo solo lo informativo (lo que está bien va en la línea de arriba)');
    check(!(await ev(`!!document.getElementById('sysinfo') || !!document.getElementById('tally')`)), 'sin cuadro de placa/BIOS ni contadores repetidos');
    const vis = await ev(`(() => { const v = document.getElementById('view-diag'); return v.innerText; })()`);
    check(!/Solo se lee\. Los botones|Solo se muestran los cierres|Guarda una copia, quita las reglas/.test(vis), 'sin párrafos de explicación a la vista');
    const chrome0 = vis.length - (await ev(`document.getElementById('dg-todo').innerText.length`));
    check(chrome0 < 400, 'fuera de lo que pide atención, poco texto a la vista con «Más detalles» plegado', `${chrome0} caracteres de ${vis.length}`);
    fs.writeFileSync(path.join(outDir, 'diag-texto.txt'), vis);
    check((await txt('#diag-sub')).startsWith(`Últimos ${days} días · `) && /encendido hace/.test(await txt('#diag-sub')), 'debajo del título: días, Windows, encendido y hora en una línea', await txt('#diag-sub'));
    // botón de la protección del procesador: dos pasos y el resultado debajo de la lista
    if (posHot.some((x) => x.open === 'cpumit')) {
      await sent();
      const clickMit = () => ev(`[...document.querySelectorAll('#dg-todo button')].find((b) => /encenderla|Seguro/.test(b.textContent)).click()`);
      await clickMit(); await sleep(120);
      check(!(await sent()).some((m) => m.cmd === 'secMit'), 'el primer clic solo pide confirmar');
      await clickMit(); await sleep(120);
      check((await sent()).some((m) => m.cmd === 'secMit'), 'confirmado: manda secMit');
      await emit('secDone', { ok: true, message: 'Listo: encendida. Reinicia para que tenga efecto.' });
      await emit('secPos', D.pos.map((x) => (x.open === 'cpumit' ? { ...x, level: 'ok', detail: 'Encendida.' } : x))); await sleep(100);   // la app vuelve a leer la seguridad justo después
      check(!(await ev(`[...document.querySelectorAll('#dg-todo button')].some((b) => /Encendiendo/.test(b.textContent))`)) && !(await ev(`[...document.querySelectorAll('#dg-todo strong')].some((x) => /procesador/.test(x.textContent))`)), 'ya encendida: sale de la lista de arriba y no queda un botón «Encendiendo…»');
      check(await visible('#secpos-msg') && (await txt('#secpos-msg')).startsWith('Listo'), 'el resultado sale justo debajo de la lista de arriba');
      await emit('secPos', D.pos); await ev(`document.getElementById('secpos-msg').textContent = ''`); await sleep(100);   // vuelta al estado leído, para la captura
    }
    for (const w of [1000, 720]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: 1100, deviceScaleFactor: 1, mobile: false }); await sleep(200);
      check(await ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`), `a ${w} px no se sale de lado`);
    }
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    await ev(`document.querySelectorAll('.intro, #intro, .overlay, .scrim, .tour, #tour, #terms, .scan').forEach((n) => n.remove())`); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'diag.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    // Defender apagado: su tarjeta sube arriba con el botón, sin abrir nada
    await emit('sec', { running: false, realTime: false, sigAgeDays: null, sigVersion: null, canScan: false, needsReboot: false, blocks: [{ label: 'Directiva DisableAntiSpyware' }], others: [] }); await sleep(150);
    check(await ev(`document.getElementById('dg-top').contains(document.getElementById('sec'))`) && await visible('#sec') && [...(await ev(`[...document.querySelectorAll('#sec button')].map((b) => b.textContent)`))].includes('Activar Defender'), 'Defender apagado: la tarjeta sube arriba con «Activar Defender»');
    check(await ev(`document.getElementById('dg-sum').dataset.tone`) === 'bad' && (await txt('#dg-sum .dg-sum-head strong')) === `${want + 1} cosas para revisar` && !(await ev(`[...document.querySelectorAll('#dg-sum .dg-ok-i')].some((x) => x.textContent === 'Antivirus')`)), 'Defender apagado: cuenta en el resumen, en rojo, y sale de la línea de lo que está bien');
    check(!/Guarda una copia, quita las reglas/.test(await ev(`document.getElementById('sec').innerText`)) && (await ev(`[...document.querySelectorAll('#sec button')].find((b) => b.textContent === 'Activar Defender').title`)).includes('Guarda una copia'), 'qué hace «Activar Defender» va en el título del botón');
    await emit('sec', D.sec); await sleep(100);
    check(await ev(`document.getElementById('dg-more-body').contains(document.getElementById('sec'))`), 'Defender protegiendo otra vez: la tarjeta vuelve a «Más detalles»');
    // todo bien: una frase en verde y nada más arriba
    await emit('diagRun', { ...D.diag, items: D.diag.items.map((i) => ({ ...i, level: 'ok' })), crashes: [] });
    await emit('secPos', D.pos.map((x) => ({ ...x, level: 'ok' }))); await sleep(150);
    check((await txt('#dg-sum .dg-sum-head strong')) === 'Todo en orden' && await ev(`document.getElementById('dg-sum').dataset.tone`) === 'ok' && !(await visible('#dg-todo')), 'todo bien: «Todo en orden» y sin lista arriba');
    check((await txt('#crash-list')).includes('Nada se cerró'), 'sin cierres: lo dice dentro de «Más detalles»');
    // idiomas: el resumen se traduce
    for (const [lang, word] of [['en', 'All good'], ['pt', ''], ['fr', ''], ['de', '']]) {
      await ev(`window.vigiaI18n.set(${JSON.stringify(lang)})`); await sleep(200);
      const tt = await txt('#dg-sum .dg-sum-head strong');
      check(tt && tt !== 'Todo en orden' && (!word || tt === word), `${lang}: el resumen sale traducido`, tt);
    }
    await ev(`window.vigiaI18n.set('es')`);
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-diag.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
