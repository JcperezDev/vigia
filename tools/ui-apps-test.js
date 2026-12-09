// Uso: node tools/ui-apps-test.js <chrome.exe> <app/Vigia/wwwroot> <apps.json de --apps-scan> <Vigia.exe> <carpeta VIGIA_DATA> <carpeta de salida>
// Abre la vista Apps en Chrome sin ventana con un WebView falso. No quita nada: el plan sale de --apps-plan (solo lectura).
// Prueba de la vista Apps en Chrome headless (sin ventana) con un WebView simulado.
// No toca Windows: el "backend" es este script; el plan sale de Vigia.exe --apps-plan (solo lectura).
'use strict';
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, scanFile, exe, dataDir, outDir] = process.argv;
const PORT = 9347;
const scan = JSON.parse(fs.readFileSync(scanFile, 'utf8').replace(/^\uFEFF/, ''));

// Este PC ya está limpio: se añaden apps simuladas (claramente falsas) para ejercitar opcionales/útiles/OEM/aprovisionadas.
const fake = (o) => ({ kind: 'appx', publisher: 'Microsoft Corporation', version: '1.0.0.0', arch: 'X64', origin: 'microsoft', why: '', detail: '',
  risk: 'bajo', me: true, others: 0, provisioned: false, deps: [], dependents: [], recovery: 'B', recoveryText: 'Se reinstala desde Microsoft Store si sigue publicada. Sus datos no vuelven.',
  minMode: 'safe', blocked: null, recommended: false, catalogId: null, returned: false, msi: null, scope: '', sizeKb: 0, ...o,
  family: `${o.name}_8wekyb3d8bbwe`, key: `${o.name}_1.0.0.0_x64__8wekyb3d8bbwe`, display: o.display || o.name });
const sim = [
  fake({ name: 'Microsoft.BingNews', display: 'Noticias', category: 'optional', recommended: true }),
  fake({ name: 'Microsoft.BingWeather', display: 'El tiempo', category: 'optional', recommended: true, provisioned: true }),
  fake({ name: 'Microsoft.Copilot', display: 'Copilot', category: 'useful', minMode: 'custom', risk: 'medio' }),
  fake({ name: 'Fabrikam.Promo', display: 'Promo OEM', category: 'oem', origin: 'oem', publisher: 'Fabrikam', minMode: 'advanced', risk: 'alto' }),
  fake({ name: 'Microsoft.GetHelp', display: 'Solo aprovisionada', category: 'optional', me: false, provisioned: true }),
];
const data = { ...scan, apps: [...sim, ...scan.apps] };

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

    // 1. abrir la vista pide el inventario (no lo inventa)
    await sent();
    await ev(`document.querySelector('.nav[data-view="apps"]').click()`); await sleep(200);
    let s = await sent();
    check(s.some((m) => m.cmd === 'appsScan'), 'abrir Apps pide appsScan', JSON.stringify(s.map((m) => m.cmd)));
    check(await ev(`!document.getElementById('view-apps').hidden`), 'la vista Apps se ve');

    // 2. fallo de lectura: aviso, no lista vacía
    await emit('apps', { ok: false, error: 'Windows tardó más de 90 s en dar la lista de apps.', apps: [], win32: [], history: [] });
    check(await ev(`document.getElementById('ap-list').textContent.includes('No pude leer las apps')`), 'fallo de lectura = aviso, no lista vacía');
    check(await ev(`document.getElementById('ap-export').disabled`), 'exportar desactivado si no se pudo leer');

    // 2b. PC ya limpio (inventario real, sin simuladas): abre en Programas, cada uno con su botón; lo protegido oculto
    await emit('apps', { ...scan, warnings: [...(scan.warnings || []), 'allusers: Access is denied.', 'provisioned: The requested operation requires elevation.'], allUsers: false }); await sleep(250);
    const clean = await ev(`(() => { const rows = [...document.querySelectorAll('#ap-list li.ap-row')];
      return { tab: document.querySelector('#ap-tabs [aria-checked="true"]')?.dataset.tab, n: rows.length, btns: rows.filter((r) => r.querySelector('button')?.textContent === 'Desinstalar').length,
        off: rows.filter((r) => r.classList.contains('off-limits')).length, more: document.getElementById('ap-more').textContent, warn: document.getElementById('ap-warn').textContent,
        bar: getComputedStyle(document.getElementById('ap-bar')).display, nP: document.getElementById('ap-n-programs').textContent }; })()`);
    const progFree = scan.win32.filter((a) => !a.blocked && a.category !== 'protected' && a.minMode !== 'never').length;
    const progProt = scan.win32.length - progFree;
    check(clean.tab === (progFree ? 'programs' : 'apps'), 'abre en Programas si hay alguno que desinstalar', clean.tab);
    if (progFree) {
      check(clean.btns === progFree && clean.n === progFree, 'un botón Desinstalar por programa, nada en gris', `${clean.btns}/${progFree}`);
      check(clean.nP === String(progFree), 'el número de la pestaña cuenta lo que se puede quitar', clean.nP);
      check(clean.off === 0 && (progProt === 0 || clean.more.startsWith(`No se pueden quitar (${progProt})`)), 'lo protegido no se ve hasta «Mostrar»', clean.more.slice(0, 80));
      await ev(`document.querySelector('#ap-more button').click()`); await sleep(100);
      const shown = await ev(`(() => { const rows = [...document.querySelectorAll('#ap-list li.ap-row')]; const i = rows.findIndex((r) => r.classList.contains('off-limits'));
        return { off: rows.filter((r) => r.classList.contains('off-limits')).length, first: i, lastOn: rows.map((r) => !r.classList.contains('off-limits')).lastIndexOf(true), btn: rows.filter((r) => r.classList.contains('off-limits') && r.querySelector('button, input')).length }; })()`);
      check(shown.off === progProt && shown.lastOn < shown.first && shown.btn === 0, '«Mostrar»: protegidos al final, sin botón ni casilla', JSON.stringify(shown));
      await ev(`document.querySelector('#ap-more button').click()`); await sleep(100);
    }
    check(clean.bar === 'none', 'sin nada marcado no se ve la barra de abajo', clean.bar);
    check(!/Access is denied|requires elevation/.test(clean.warn), 'sin el error en inglés de permisos', clean.warn.slice(0, 160));

    // 2c. desinstalar un programa: pide confirmar, manda solo la clave y bloquea los demás botones mientras tanto
    const prog = scan.win32.find((a) => !a.blocked && a.category !== 'protected' && a.minMode !== 'never');
    if (prog) {
      await sent();
      await ev(`document.querySelector('#ap-list li.ap-prog button').click()`); await sleep(100);
      check(await ev(`document.getElementById('ask').open`), 'Desinstalar pide confirmación');
      s = await sent(); check(!s.some((m) => m.cmd === 'appsUninstall'), 'sin confirmar no se manda nada', JSON.stringify(s));
      await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
      s = await sent(); const un = s.find((m) => m.cmd === 'appsUninstall');
      check(!!un && un.key === prog.key && Object.keys(un).length === 2, 'manda appsUninstall con la clave y nada más', JSON.stringify(un));
      check(await ev(`[...document.querySelectorAll('#ap-list li.ap-prog button')].every((b) => b.disabled)`), 'uno a la vez: los demás botones esperan');
      await emit('appsUninstalled', { key: prog.key, state: 'still-there', message: 'Sigue instalado. Si cerraste el desinstalador sin terminar, no pasó nada.' }); await sleep(50);
      check(await ev(`document.getElementById('ap-result').textContent.includes('Sigue instalado')`), 'si lo cancelaste en su ventana lo dice');
      check(await ev(`[...document.querySelectorAll('#ap-list li.ap-prog button')].every((b) => !b.disabled)`), 'después los botones vuelven');
      await emit('appsUninstalled', { key: prog.key, state: 'uninstalled', message: null }); await sleep(50);
      check(await ev(`document.getElementById('ap-result').textContent`) === `${prog.display} — Desinstalado`, 'desinstalado: lo dice con el nombre');
    }

    // 3. inventario real de este PC + simuladas, pestaña Apps
    const t0 = Date.now(); await emit('apps', data); const tRender = Date.now() - t0;
    await ev(`document.querySelector('#ap-tabs [data-tab="apps"]').click()`); await sleep(100);
    const appsFree = data.apps.filter((a) => !a.blocked && a.category !== 'protected' && a.minMode !== 'never');
    const rows = await ev(`document.querySelectorAll('#ap-list li.ap-row').length`);
    check(rows === appsFree.length, 'Apps: solo se ven las que se pueden quitar', `${rows} vs ${appsFree.length}`);
    check(await ev(`document.getElementById('ap-n-apps').textContent`) === String(appsFree.length), 'número de la pestaña Apps');
    check(await ev(`[...document.querySelectorAll('#ap-list input[type=checkbox]')].every(c => !c.checked)`), 'nada viene marcado de entrada');
    check(await ev(`document.getElementById('ap-bar').hidden && !document.getElementById('ap-rec').hidden`), 'sin nada marcado no sale la barra; «Marcar las recomendadas» está arriba');
    const cop = 'Microsoft.Copilot_1.0.0.0_x64__8wekyb3d8bbwe';
    check(!(await ev(`document.getElementById(${JSON.stringify('ap-' + cop)}).disabled`)), 'Copilot (útil) se puede elegir a mano');
    check(await ev(`!document.querySelector('#ap-mode, #ap-filters, #ap-stats')`), 'sin modos, filtros ni contadores de más');

    // 4. «Recomendadas»: solo las recomendadas
    await ev(`document.getElementById('ap-rec').click()`); await sleep(50);
    const bar = await ev(`document.getElementById('ap-bar-t').textContent`);
    check(/^2 seleccionadas$/.test(bar), 'recomendadas marca solo Noticias y El tiempo', bar);
    check(await ev(`!document.getElementById('ap-bar').hidden && getComputedStyle(document.getElementById('ap-bar')).display !== 'none'`), 'con algo marcado aparece la barra');
    check(await ev(`document.getElementById('ap-rec').hidden`), 'ya marcadas: «Marcar las recomendadas» se esconde');
    // 5. marcar no ejecuta nada
    s = await sent();
    check(!s.some((m) => ['appsRun', 'bloatRemove'].includes(m.cmd)), 'marcar casillas no ejecuta nada', JSON.stringify(s.map((m) => m.cmd)));

    // 6. buscador sobre la lista cargada (sin pedir nada al backend)
    await ev(`(() => { const q = document.getElementById('ap-q'); q.value = 'noticias'; q.dispatchEvent(new Event('input')); })()`); await sleep(300);
    const qr = await ev(`[...document.querySelectorAll('#ap-list li.ap-row strong')].map(x => x.textContent)`);
    check(qr.length === 1 && qr[0] === 'Noticias', 'buscar «noticias»', JSON.stringify(qr));
    s = await sent(); check(s.length === 0, 'buscar no consulta al backend', JSON.stringify(s));
    await ev(`(() => { const q = document.getElementById('ap-q'); q.value = 'zzzz-no'; q.dispatchEvent(new Event('input')); })()`); await sleep(300);
    check(await ev(`document.getElementById('ap-list').textContent.includes('Nada coincide')`), 'búsqueda sin resultados lo dice');

    // 6b. lo buscado sale esté en la pestaña que esté: «Noticias» es app de la Store y aquí se busca
    //     desde Programas, que es lo que hacía la gente (buscaba Spotify y no salía nada).
    await ev(`document.querySelector('#ap-tabs [data-tab="programs"]').click()`); await sleep(100);
    await ev(`(() => { const q = document.getElementById('ap-q'); q.value = 'noticias'; q.dispatchEvent(new Event('input')); })()`); await sleep(300);
    check(await ev(`document.querySelectorAll('#ap-list li.ap-row').length`) === 0, 'en Programas no hay filas para una app de la Store');
    check(await ev(`document.getElementById('ap-n-apps').textContent`) === '1', 'el número de la otra pestaña cuenta la coincidencia',
      await ev(`document.getElementById('ap-n-apps').textContent`));
    check(await ev(`document.getElementById('ap-n-programs').textContent`) === '0', 'el número de la pestaña de aquí baja a cero',
      await ev(`document.getElementById('ap-n-programs').textContent`));
    const aviso = await ev(`document.getElementById('ap-list').textContent`);
    check(/Aquí no hay nada con eso, pero en la otra pestaña sí/.test(aviso), 'dice que está en la otra pestaña', aviso.slice(0, 140));
    check(!/Nada coincide/.test(aviso), 'y no repite el «Nada coincide» que dejaba a la gente parada', aviso.slice(0, 140));
    const botones = await ev(`[...document.querySelectorAll('#ap-list button')].map((b) => b.textContent)`);
    check(botones.some((x) => /Ver en Apps de Windows \(1\)/.test(x)), 'botón para ir donde está, con el número', JSON.stringify(botones));
    await ev(`[...document.querySelectorAll('#ap-list button')].find((b) => /Ver en/.test(b.textContent)).click()`); await sleep(150);
    const tras = await ev(`[...document.querySelectorAll('#ap-list li.ap-row strong')].map((x) => x.textContent)`);
    check(tras.length === 1 && tras[0] === 'Noticias', 'el botón lleva a la pestaña donde está y ahí sí sale', JSON.stringify(tras));
    check(await ev(`document.getElementById('ap-q').value`) === 'noticias', 'al cambiar de pestaña la búsqueda no se pierde');
    check(await ev(`document.querySelector('#ap-tabs [data-tab="apps"]').getAttribute('aria-checked')`) === 'true', 'la pestaña de destino queda marcada');
    s = await sent(); check(!s.some((m) => ['appsRun', 'appsUninstall', 'bloatRemove'].includes(m.cmd)), 'cambiar de pestaña buscando no ejecuta nada', JSON.stringify(s.map((m) => m.cmd)));
    await ev(`(() => { const q = document.getElementById('ap-q'); q.value = ''; q.dispatchEvent(new Event('input')); })()`); await sleep(300);

    // 7. vista previa obligatoria con el plan real del backend (Vigia.exe --apps-plan, solo lectura)
    await ev(`document.getElementById('ap-review').click()`); await sleep(50);
    s = await sent(); const prev = s.find((m) => m.cmd === 'appsPreview');
    check(!!prev && prev.keys.length === 2 && prev.deprovision.length === 0, 'revisar manda solo claves y modo', JSON.stringify(prev));
    const realKeys = [...data.apps.filter((a) => !a.key.includes('_8wekyb3d8bbwe') || !sim.some((x) => x.key === a.key)).slice(0, 2).map((a) => a.key), ...prev.keys];
    const planOut = path.join(outDir, 'plan-ui.json');
    execFileSync(exe, ['--apps-plan', realKeys.join('|'), planOut, prev.mode], { env: { ...process.env, VIGIA_DATA: dataDir }, windowsHide: true });
    const plan = JSON.parse(fs.readFileSync(planOut, 'utf8').replace(/^\uFEFF/, ''));
    await emit('appsPlan', plan); await sleep(50);
    check(await ev(`!document.getElementById('ap-plan').hidden`), 'se muestra el plan');
    check(await ev(`document.querySelectorAll('#ap-sum dd').length`) === 10, 'resumen del plan con 10 datos');
    check(await ev(`document.getElementById('ap-go').disabled`), '«Quitar ahora» bloqueado hasta aceptar');
    check(await ev(`document.querySelectorAll('#ap-plan-list li').length`) === plan.items.length, 'una fila por app del plan', String(plan.items.length));
    const okN = plan.items.filter((i) => i.ok).length;
    check(okN === 0 ? await ev(`document.getElementById('ap-agree').disabled`) : true, 'si nada se puede quitar no se puede aceptar', `ok=${okN}`);
    // Simulado: un plan con una app lista (el backend real de este PC no tiene opcionales instaladas)
    const fplan = { token: 'abc123', mode: 'safe', changed: false, summary: { selected: 1, ready: 1, protected: 0, unsupported: 0, admin: 0, users: 'Solo tu usuario', deprovision: 1, noAutoRestore: 0, running: 0, restart: 'No hace falta reiniciar.' },
      items: [{ key: sim[1].key, display: 'El tiempo', ok: true, action: 'remove-user+deprovision', problem: null, keep: '', consequences: ['Se borran sus datos locales en tu usuario (ajustes, archivos sin sincronizar).'], recovery: 'B', recoveryText: 'x', admin: true, running: [], users: 'Tu usuario y los usuarios nuevos', dependents: [], publisher: 'Microsoft Corporation', version: '1.0.0.0' }] };
    await emit('appsPlan', fplan); await sleep(50);
    check(!(await ev(`document.getElementById('ap-agree2-row').hidden`)), 'aprovisionamiento: segunda confirmación aparte');
    await ev(`document.getElementById('ap-agree').click()`);
    check(await ev(`document.getElementById('ap-go').disabled`), 'con una sola casilla sigue bloqueado si hay aprovisionamiento');
    await ev(`document.getElementById('ap-agree2').click()`);
    check(!(await ev(`document.getElementById('ap-go').disabled`)), 'con las dos casillas se habilita');
    await ev(`document.getElementById('ap-go').click()`); await sleep(50);
    s = await sent(); const run = s.find((m) => m.cmd === 'appsRun');
    check(!!run && run.token === 'abc123', 'ejecutar manda el token del plan visto', JSON.stringify(run));
    check(!(await ev(`document.getElementById('ap-stop').hidden`)), 'botón cancelar visible durante la ejecución');
    await ev(`document.getElementById('ap-stop').click()`); s = await sent();
    check(s.some((m) => m.cmd === 'appsCancel'), 'cancelar manda appsCancel');
    await emit('appsStep', { key: sim[1].key, state: 'removed', error: null });
    await emit('appsDone', { changed: false, steps: [{ key: sim[1].key, state: 'removed' }], removed: 1, failed: 0, skipped: 0, notStarted: 0, stopped: false, stopReason: null });
    check(await ev(`document.getElementById('ap-run-result').textContent.startsWith('1 hecha')`), 'resumen final', await ev(`document.getElementById('ap-run-result').textContent`));
    // inventario cambiado entre vista previa y ejecución
    await emit('appsDone', { changed: true, newPlan: fplan, steps: [] });
    check(await ev(`document.getElementById('ap-run-result').textContent.includes('cambiaron')`), 'inventario cambiado: plan nuevo y nada ejecutado');

    // 8. aprovisionamiento: casilla aparte, desmarcada; protegidas no se pueden marcar
    await ev(`document.getElementById('ap-clear').click()`); await sleep(50);
    await ev(`document.getElementById(${JSON.stringify('ap-' + sim[1].key)}).click()`); await sleep(50);
    check(await ev(`!!document.querySelector('.ap-deprov input')`), 'casilla aparte para el aprovisionamiento');
    check(await ev(`!document.querySelector('.ap-deprov input').checked`), 'aprovisionamiento desmarcado por defecto');
    await ev(`document.querySelector('#ap-more button')?.click()`); await sleep(100);
    check(await ev(`[...document.querySelectorAll('#ap-list li.off-limits')].every(li => !li.querySelector('input, button'))`), 'protegidas: ni casilla ni botón');

    // 9. historial: «Recuperar» solo con A/B
    await emit('apps', { ...data, history: [
      { id: 'aaaaaaaaaaaa', display: 'El tiempo', at: '2026-10-29T10:00:00Z', op: 'remove-user', state: 'removed', restore: 'B', recovery: 'B' },
      { id: 'bbbbbbbbbbbb', display: 'Programa X', at: '2026-10-29T10:01:00Z', op: 'win32-settings', state: 'opened', restore: 'C', recovery: 'C' },
      { id: 'cccccccccccc', display: 'Correo y Calendario', at: '2026-10-29T10:02:00Z', op: 'remove-user', state: 'failed', error: 'Acceso denegado (0x80070005)', restore: 'D', recovery: 'D' }] });
    const hb = await ev(`[...document.querySelectorAll('#ap-hist-list li')].map(li => !!li.querySelector('button'))`);
    check(JSON.stringify(hb) === '[true,false,false]', 'historial: botón solo donde hay recuperación real', JSON.stringify(hb));

    // 10. cientos de apps: 600 simuladas
    const many = Array.from({ length: 600 }, (_, i) => fake({ name: `Prueba.App${i}`, display: `App de prueba ${i}`, category: i % 3 ? 'unknown' : 'optional', origin: 'third', publisher: 'Fabrikam' }));
    const t1 = Date.now(); await emit('apps', { ...data, apps: [...data.apps, ...many] }); const tMany = Date.now() - t1;
    check(await ev(`document.querySelectorAll('#ap-list li.ap-row:not(.off-limits)').length`) === 600 + appsFree.length, '600+ apps: se ven todas las que se pueden quitar');
    check(tMany < 1500, '600+ apps se dibujan rápido', `${tMany} ms`);
    const t2 = Date.now(); await ev(`(() => { const q = document.getElementById('ap-q'); q.value = 'prueba 59'; q.dispatchEvent(new Event('input')); })()`); await sleep(250);
    check(await ev(`document.querySelectorAll('#ap-list li.ap-row:not(.off-limits)').length`) === 16, 'búsqueda en 700 apps (59, 159…559 y 590–599)', await ev(`document.querySelectorAll('#ap-list li.ap-row').length`) + ` filas, ${Date.now() - t2} ms`);
    results.push(`info render inicial ${tRender} ms, 700 apps ${tMany} ms`);

    // 10b. «Sin usar desde hace…»: solo lo que tiene fecha; sin dato no entra ni se inventa; protegidas nunca
    { const day = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
      await ev(`(() => { const q = document.getElementById('ap-q'); q.value = ''; q.dispatchEvent(new Event('input')); })()`); await sleep(200);
      const W = [fake({ kind: 'win32', key: 'w-old', name: 'Viejo', display: 'Programa viejo', lastUsed: day(400), usedFrom: 'arranque', category: 'unknown', origin: 'third', installed: null }),
        fake({ kind: 'win32', key: 'w-mid', name: 'Medio', display: 'Programa medio', lastUsed: day(100), usedFrom: 'steam', category: 'unknown', origin: 'third' }),
        fake({ kind: 'win32', key: 'w-new', name: 'Nuevo', display: 'Programa nuevo', lastUsed: day(2), usedFrom: 'semana', category: 'unknown', origin: 'third' }),
        fake({ kind: 'win32', key: 'w-none', name: 'SinDato', display: 'Programa sin dato', category: 'unknown', origin: 'third' }),
        fake({ kind: 'win32', key: 'w-prot', name: 'Prot', display: 'Driver viejo', lastUsed: day(900), category: 'protected', origin: 'third' })].map((w) => ({ ...w, uninstallable: true, scope: 'machine', sizeKb: 1000 }));
      const U = { ...data, win32: W, usage: { start: false, prefetch: false, week: true, steam: true } };
      await emit('apps', U); await sleep(200);
      await ev(`document.querySelector('#ap-tabs [data-tab="programs"]').click()`); await sleep(100);
      const names = () => ev(`[...document.querySelectorAll('#ap-list li.ap-row:not(.off-limits) .ap-body > strong')].map((b) => b.textContent)`);
      check(await ev(`document.getElementById('ap-idle-note').hidden`), 'sin filtro: no hay nota de uso');
      check(await ev(`document.querySelector('#ap-list').textContent.includes('Usado por última vez el')`), 'la fecha de último uso se ve en la fila');
      const pick = async (v) => { await ev(`(() => { const s = document.getElementById('ap-idle'); s.value = '${v}'; s.dispatchEvent(new Event('change')); })()`); await sleep(120); };
      await pick(90); let n = await names();
      check(JSON.stringify(n) === JSON.stringify(['Programa viejo', 'Programa medio']), '3 meses: solo los que tienen fecha de hace 3 meses o más, el más viejo primero', JSON.stringify(n));
      const note = await ev(`document.getElementById('ap-idle-note').textContent`);
      check(/Sin usar desde hace 3 meses: 2\./.test(note) && /Sin dato de uso: 1\./.test(note), 'la nota cuenta los sin usar y los sin dato', note);
      check(note.includes('no está anotando') && await ev(`document.getElementById('ap-idle-note').classList.contains('lv-warn')`), 'si Windows no anota los programas, lo avisa', note);
      check(!n.includes('Programa sin dato') && !n.includes('Driver viejo'), 'sin dato y protegidas nunca salen como «sin usar»');
      await pick(365); n = await names();
      check(JSON.stringify(n) === JSON.stringify(['Programa viejo']), '1 año: solo el de hace más de un año', JSON.stringify(n));
      await sent();
      await ev(`document.querySelector('#ap-list li.ap-prog button')?.click()`); await sleep(100);
      const s0 = await sent();
      check(!s0.some((m) => m.cmd === 'appsUninstall') && await ev(`document.getElementById('ask').open`), 'filtrar no quita nada: desinstalar sigue pidiendo confirmación', JSON.stringify(s0));
      await ev(`document.getElementById('ask-no')?.click() ?? document.getElementById('ask').close()`); await sleep(80);
      await emit('apps', { ...U, usage: { start: true, prefetch: true } }); await sleep(150);
      check(!(await ev(`document.getElementById('ap-idle-note').textContent`)).includes('no está anotando'), 'con las fuentes vivas no sale el aviso');
      await pick(0); n = await names();
      check(n.length === 4, 'cualquier tiempo: vuelven todos (con y sin dato)', JSON.stringify(n));
    }

    // 11. inglés: las etiquetas nuevas salen traducidas
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('vigia-lang', 'en'); } catch {}` });
    await cdp('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(100); try { if (await ev(`document.readyState === 'complete' && !!document.querySelector('.nav[data-view="apps"]')`)) break; } catch { /* navegando */ } } await sleep(300);
    await ev(`document.querySelector('.nav[data-view="apps"]').click()`); await sleep(100);
    await emit('apps', data); await sleep(400);
    await ev(`document.querySelector('#ap-tabs [data-tab="apps"]').click()`); await sleep(200);
    const en = await ev(`document.getElementById('view-apps').innerText`);
    fs.writeFileSync(path.join(outDir, 'view-apps-en.txt'), en);
    const esLeft = ['Programas', 'Revisar selección', 'No se pueden quitar', 'Marca las que no uses', 'Marcar las recomendadas', 'Buscar', 'Útil', 'Opcional'].filter((w) => en.includes(w));
    check(esLeft.length === 0, 'inglés: sin restos en español en las etiquetas clave', esLeft.join(', '));
    check(en.includes('Programs') && en.includes('Select the recommended ones'), 'inglés: textos traducidos', en.slice(0, 200));
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'apps-en.png'), Buffer.from(r.data, 'base64')));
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
