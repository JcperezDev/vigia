// Uso: node tools/ui-pp-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado: la tarjeta «Plan de energía» de Ajustes solo lee
// al abrir, cambia de plan solo con el clic, enseña el resultado y respeta la protección de portátil.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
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
    await ev(`try { localStorage.setItem('vigia-tour', '1'); } catch {}`);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    const B = '381b4222-f694-41f0-9685-ff5bb260df2e', H = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', X = 'de37035d-1db8-4e92-9997-c467a654b4db';
    const plans = (act, blocked = null) => ({ plans: [{ id: B, name: 'Equilibrado', active: act === B }, { id: H, name: 'Alto rendimiento', active: act === H }, { id: X, name: 'Plan de otro programa', active: act === X }], blocked });
    await ev(`document.querySelector('.nav[data-view="tweaks"]').click()`); await sleep(200);
    await ev(`document.querySelector('#view-tweaks .tw-one').open = true`); await sleep(100);
    const s0 = await sent();
    check(s0.some((m) => m.cmd === 'plansGet') && s0.some((m) => m.cmd === 'tweaksList'), 'al abrir Ajustes se leen los planes y los ajustes');
    check(!s0.some((m) => m.cmd === 'planUse'), 'abrir Ajustes no cambia el plan');
    await emit('plans', { plans: [], blocked: null }); await sleep(100);
    check(!(await visible('#pp-box')), 'sin planes leídos la tarjeta no sale');
    await emit('plans', plans(H)); await sleep(150);
    check(await visible('#pp-box'), 'con planes la tarjeta sale');
    check(await ev(`document.querySelectorAll('#pp-list li').length`) === 3, 'una fila por plan');
    check(await ev(`document.querySelectorAll('#pp-list li.is-on').length`) === 1 && (await txt('#pp-list li.is-on')).includes('Alto rendimiento') && (await txt('#pp-list li.is-on')).includes('En uso'), 'marca el que está en uso');
    check(await ev(`document.querySelectorAll('#pp-list button').length`) === 2 && !(await ev(`!!document.querySelector('#pp-list li.is-on button')`)), 'botón «Usar este» solo en los que no se usan');
    check((await txt('#pp-list')).includes('trae Windows') && !(await ev(`[...document.querySelectorAll('#pp-list li')][2].querySelectorAll('p').length`)), 'explica los de Windows; de uno desconocido no inventa nada');
    check(!/FPS|ms\b|%/.test(await txt('#pp-box')), 'sin cifras de rendimiento', await txt('#pp-box'));
    await ev(`document.querySelector('#pp-list button[data-plan="${B}"]').click()`); await sleep(100);
    const use = (await sent()).filter((m) => m.cmd === 'planUse');
    check(use.length === 1 && use[0].id === B, 'el clic manda solo ese plan', JSON.stringify(use));
    check((await txt(`#pp-list button[data-plan="${B}"]`)).includes('Cambiando'), 'el botón dice que está cambiando');
    await emit('planDone', { ok: true, message: 'Ahora usas «Equilibrado». El de antes («Alto rendimiento») vuelve desde Copias.' });
    await emit('plans', plans(B)); await sleep(150);
    check((await txt('#pp-list li.is-on')).includes('Equilibrado') && (await txt('#pp-list li.is-on')).includes('vuelve desde Copias'), 'enseña el resultado en la fila del plan nuevo');
    check(await ev(`document.querySelectorAll('#pp-list .net-tw-state').length`) === 1, 'solo el plan en uso lleva etiqueta');
    await emit('plans', plans(B, 'Protegido por «Batería y suspensión»: Vigia no cambia el plan de energía.')); await sleep(150);
    check(await ev(`document.querySelectorAll('#pp-list button').length`) === 0 && (await txt('#pp-list')).includes('Protegido por'), 'con la protección de portátil no hay botones y dice por qué');
    await emit('plans', plans(B)); await sleep(150);
    await ev(`document.getElementById('pp-box').scrollIntoView()`); await sleep(150);
    { const r = await ev(`(() => { const b = document.getElementById('pp-box').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
      const shot = await cdp('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
      fs.writeFileSync(path.join(outDir, 'planes.png'), Buffer.from(shot.data, 'base64')); }
    // en inglés: textos traducidos
    // ajustes de Windows nuevos (0.21.9): salen en Ajustes con su texto del catálogo
    const cat = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../app/Vigia/tweaks.json'), 'utf8').replace(/^\uFEFF/, ''));
    const NEW = ["lockscreen-tips-off", "finish-setup-off", "online-tips-off", "startup-sound-off", "long-paths", "photo-viewer", "autoplay-off", "restart-apps-off", "quick-access-frequent-off", "explorer-separate", "new-app-alert-off", "openwith-store-off", "ink-workspace-off", "active-hours-wide", "shortcut-suffix-off", "taskbar-thumbs-fast", "peek-desktop-off", "taskbar-left", "taskbar-center", "clock-seconds", "search-icon", "taskview-off", "taskbar-nogroup", "start-recs-off", "start-more-pins", "file-extensions", "hidden-files", "explorer-thispc", "explorer-compact", "desktop-thispc", "desktop-userfolder", "desktop-controlpanel", "wallpaper-quality", "explorer-fullpath", "explorer-checkboxes", "onedrive-ads-off", "dark-mode", "accent-titlebars", "accent-taskbar", "shake-off", "snap-flyout-off", "snap-assist-off", "alttab-windows", "phonelink-off", "store-autoupdate-off", "crash-dump-small", "remote-registry-off", "linktracking-off", "cdp-off", "feedback-prompts-off", "inventory-off", "app-telemetry-off", "steps-recorder-off", "ceip-off", "kms-avs-off", "speech-models-off", "edge-privacy", "restart-signon-off", "recent-files-off", "track-programs-off", "search-history-off", "clicktodo-off", "typing-insights-off", "findmy-off", "lockscreen-camera-off", "apps-diag-off", "apps-account-off", "apps-voice-off", "sms-sync-off", "maps-autoupdate-off", "wmdrm-online-off", "onedrive-presignin-off", "anon-enum-off", "remote-assist-off", "storage-sense-off", "thumbsdb-net-off", "keyboard-repeat-fast", "menus-fast", "numlock-on", "langswitch-hotkey-off", "pointer-speed-default", "mouse-wake-off"];
    const tv = (c) => ({ id: c.id, group: c.group, title: c.title, detail: c.detail, risk: c.risk, source: c.source || '', reboot: !!c.reboot, tested: false, state: 'off', hasBackup: false, blocked: null, status: c.status, note: null, ask: c.ask || null, own: false });
    const newCat = NEW.map((id) => cat.find((c) => c.id === id)).filter(c => !c?.retired).concat(cat.find(c => c.id === 'taskbar-icons'));
    check(newCat.every(Boolean), 'los ajustes nuevos están en el catálogo');
    await emit('tweaks', { items: newCat.map(tv), laptop: false }); await sleep(200);
    { await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: ['update'], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [{ id: 'update', title: 'Windows Update', detail: 'Ningún ajuste toca las actualizaciones.' }, { id: 'laptop', title: 'Batería y suspensión', detail: 'Ni plan de energía, ni hibernación, ni ahorro de USB.' }], protectDefault: [], hasBattery: false, termsVersion: 'gpl-3.0' });
      await ev(`document.getElementById('tour-skip') && document.getElementById('tour-skip').click()`);
      await emit('plans', plans(H)); await sleep(150);
      check(await ev(`(() => { const g = document.getElementById('tw-groups'), p = document.getElementById('pp-box'); return !!(g.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); })()`), 'el plan de energía va después de los ajustes, dentro del mismo desplegable');
      await ev(`document.getElementById('pp-box').scrollIntoView({ block: 'center' })`); await sleep(150);
      fs.writeFileSync(path.join(outDir, 'ajustes-final.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    check(await ev(`document.querySelectorAll('#tw-groups input[type=checkbox]').length`) === newCat.length, 'una fila por ajuste activo; escritorio retirado fuera');
    check(await ev(`!['desktop-thispc', 'desktop-controlpanel', 'desktop-userfolder'].some(id => document.getElementById('tw-' + id))`), 'Ajustes no ofrece los tres accesos de escritorio retirados');
    const twEs = await txt('#tw-groups');
    check(newCat.every((c) => twEs.includes(c.title)), 'con su título en español');
    check(!/FPS|\bms\b/.test(twEs), 'sin cifras de rendimiento', twEs.match(/.{40}(FPS|\bms\b).{40}/)?.[0]);
    check(!(await sent()).some((m) => m.cmd === 'tweaksApply'), 'enseñarlos no aplica nada');
    { const best = ['taskbar-icons', 'start-recs-off', 'file-extensions', 'search-icon'];   // «la mejor configuración»: los de aspecto que pidió el dueño
      check((await txt('#tw-all-p')).startsWith(String(newCat.filter((c) => !c.reboot && c.risk === 'bajo' && ['recommended','optional'].includes(c.status) && (best.includes(c.id) || !c.ask && !['Red','BIOS','Seguridad','Personalizar','Servicios','Actualizaciones'].includes(c.group)) && !['print-off','boot-info','hags','hibernate-off','wer-off','update-control'].includes(c.id)).length)), '«La mejor configuración» cuenta lo seguro más los de aspecto elegidos; nada experimental', await txt('#tw-all-p')); }
    check(newCat.filter((c) => c.ask).length === 54, 'los de gusto personal llevan «Lo que cambia»', newCat.filter((c) => c.ask).length);
    check((await ev(`[...document.querySelectorAll('#tw-groups h2')].map((h) => h.textContent).join()`)).includes('Personalizar'), 'grupo «Personalizar» con barra de tareas, Inicio, Explorador, colores y ventanas');
    check((await ev(`[...document.querySelectorAll('#tw-groups h2')].map((h) => h.textContent).join()`)).includes('Seguridad'), 'grupo «Seguridad» (cuentas y carpetas, Asistencia remota)');
    // Solo iconos es una decisión aparte de lupa/escritorio; usa el mismo flujo con copia.
    const icons = cat.find(c => c.id === 'taskbar-icons'), nogroup = cat.find(c => c.id === 'taskbar-nogroup');
    await emit('tweaks', { items: [tv(icons), tv(nogroup)], laptop: false }); await sent();
    await ev(`document.querySelector('[data-select-tweak="taskbar-nogroup"]').click(); document.querySelector('[data-select-tweak="taskbar-icons"]').click()`);
    check(await ev(`document.querySelector('[data-select-tweak="taskbar-nogroup"]').getAttribute('aria-pressed') === 'false' && document.querySelector('[data-select-tweak="taskbar-icons"]').getAttribute('aria-pressed') === 'true'`), 'solo iconos y ventanas con nombre no pueden seleccionarse juntos');
    await ev(`document.querySelector('[data-personalize-tweak="taskbar-icons"]').click()`);
    check(await ev(`document.getElementById('ask').open && document.getElementById('ask-p').textContent.includes('sin etiquetas') && document.getElementById('ask-p').textContent.includes('Deshacer')`), 'solo iconos confirma agrupación, etiquetas y copia antes de aplicar');
    await ev(`document.getElementById('ask-no').click()`); await sleep(50);
    check(!(await sent()).some(m => m.cmd === 'tweaksApply'), 'cancelar solo iconos no aplica nada');
    await ev(`document.querySelector('[data-personalize-tweak="taskbar-icons"]').click(); document.getElementById('ask-yes').click()`); await sleep(50);
    check((await sent()).some(m => m.cmd === 'tweaksApply' && m.ids.join() === icons.id), 'solo iconos manda su ID propio por el flujo de copia');
    await emit('tweaksDone', { results: [{ id: icons.id, ok: true }] });
    await emit('tweaks', { items: [{ ...tv(icons), state: 'applied', hasBackup: true }, tv(nogroup)], laptop: false });
    check(await ev(`document.getElementById('tw-taskbar-icons').checked && !document.getElementById('tw-taskbar-nogroup').checked && document.querySelector('[data-personalize-tweak="taskbar-icons"]').textContent === 'Deshacer'`), 'solo iconos leído como aplicado conserva Deshacer individual');
    await sleep(1500); await ev(`document.getElementById('tw-taskbar-icons').scrollIntoView({ block: 'center' })`);
    fs.writeFileSync(path.join(outDir, 'solo-iconos.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.querySelector('[data-personalize-tweak="taskbar-icons"]').click()`);
    check((await sent()).some(m => m.cmd === 'tweaksRevert' && m.ids.join() === icons.id), 'Deshacer solo iconos usa exclusivamente su ID');
    await emit('tweaksDone', { results: [{ id: icons.id, ok: true }] });
    const protectedItems = ['update-control', 'wu-drivers-off'].map(id => ({ ...tv(cat.find(c => c.id === id)), blocked: 'No se toca: «Windows Update» está protegido.' }));
    await emit('tweaks', { items: protectedItems, laptop: false }); await sent();
    check(await ev(`document.querySelectorAll('#tw-groups details.tw-blocked:not([open])').length === 2 && !document.querySelector('#tw-groups p.why') && [...document.querySelectorAll('#tw-groups input')].every(c => c.disabled)`), 'protecciones sin párrafos naranja repetidos, motivos plegados y controles bloqueados');
    check(!/marcaste|al final de Ajustes|Lo que no se toca/.test(await txt('#tw-groups')), 'protección forzada no atribuye elección ni remite a sección inexistente');
    await ev(`document.querySelector('#tw-groups details.tw-blocked > summary')?.click()`);
    check(await ev(`document.querySelector('#tw-groups details.tw-blocked')?.open === true && document.querySelector('#tw-groups details.tw-blocked').textContent.includes('Windows Update')`), 'motivo de protección sigue accesible con control nativo');
    await sleep(1500); await ev(`document.getElementById('tw-groups').scrollIntoView({ block: 'start' })`);
    fs.writeFileSync(path.join(outDir, 'protecciones-compactas.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check(!(await sent()).some(m => m.cmd === 'tweaksApply'), 'consultar detalles de protección nunca intenta aplicar');
    // El riesgo medio conserva su texto en detalles accesibles, no en etiquetas repetidas.
    await emit('tweaks', { items: [{ ...tv(newCat[0]), risk: 'medio', reboot: true, ask: 'Consecuencia de prueba' }], laptop: false });
    check(await ev(`(() => { const d = document.querySelector('#tw-groups details.tw-risk'); return !!d && !d.open && d.querySelector('summary').textContent === 'Antes de aplicar' && d.textContent.includes('riesgo medio'); })()`), 'riesgo medio plegado, con resumen accesible y sin perder información');
    check(await ev(`!!document.querySelector('#tw-groups .tw-ask') && document.getElementById('tw-groups').textContent.includes('pide reiniciar')`), 'consecuencia y reinicio siguen visibles');
    await ev(`document.querySelector('#tw-groups details.tw-risk > summary')?.click()`);
    check(await ev(`document.querySelector('#tw-groups details.tw-risk')?.open === true`), 'detalle de riesgo se abre con su control nativo');
    fs.writeFileSync(path.join(outDir, 'riesgo-detalle-dom.html'), await ev(`document.getElementById('tw-groups').outerHTML`));
    await ev(`document.getElementById('tw-groups').scrollIntoView({ block: 'start' })`);
    fs.writeFileSync(path.join(outDir, 'riesgo-detalle.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    for (const risk of ['medio', 'alto']) {
      await emit('tweaks', { items: [{ ...tv(newCat[0]), risk, ask: null }], laptop: false });
      check(await ev(`!document.querySelector('#tw-groups .tw-risk') && !!document.querySelector('#tw-groups .risk-${risk}')`), `riesgo ${risk} sin consecuencia duplicada conserva etiqueta visible`);
    }
    // Estado aplicado no es selección: fixtures sin tocar Windows.
    const fixtures = [{ ...tv(newCat[0]), state: 'applied', hasBackup: true }, { ...tv(newCat[1]), state: 'partial' }, { ...tv(newCat[2]), state: 'na' }];
    await emit('tweaks', { items: fixtures, laptop: false });
    check(await ev(`document.getElementById('tw-${fixtures[0].id}').checked && !document.getElementById('tw-${fixtures[0].id}').disabled`), 'aplicado tiene casilla nativa marcada, interactiva');
    check(await ev(`!document.getElementById('tw-${fixtures[1].id}').checked && !document.getElementById('tw-${fixtures[2].id}').checked`), 'parcial y no aplica no se presentan como aplicados');
    check(await ev(`document.getElementById('tw-apply').disabled && document.getElementById('tw-revert').disabled`), 'estado aplicado no selecciona una operación');
    await ev(`document.querySelector('[data-select-tweak="${fixtures[0].id}"]')?.click(); document.getElementById('tw-revert').click()`);
    check((await sent()).some((m) => m.cmd === 'tweaksRevert' && m.ids.join() === fixtures[0].id), 'selección explícita permite deshacer solo el aplicado elegido');
    await emit('tweaksDone', { results: [{ id: fixtures[0].id, ok: true }] });
    check(await ev(`document.getElementById('tw-${fixtures[0].id}').checked`), 'terminar operación no borra la casilla de estado antes de releer');
    await emit('tweaks', { items: fixtures, laptop: false });
    await ev(`document.querySelector('.nav[data-view="net"]').click(); document.querySelector('.nav[data-view="tweaks"]').click()`);
    check(await ev(`document.getElementById('tw-${fixtures[0].id}').checked && document.getElementById('tw-revert').disabled`), 'al volver sigue aplicado y no queda selección anterior');
    await ev(`document.querySelector('[data-select-tweak="${fixtures[1].id}"]')?.click(); document.getElementById('tw-apply').click()`);
    check((await sent()).some((m) => m.cmd === 'tweaksApply' && m.ids.join() === fixtures[1].id), 'Aplicar manda solo selección explícita, nunca el indicador aplicado');
    await emit('tweaksDone', { results: [{ id: fixtures[1].id, ok: true }] });
    await emit('tweaks', { items: newCat.map(tv), laptop: false });
    const left = cat.find((c) => c.id === 'taskbar-left'), center = cat.find((c) => c.id === 'taskbar-center');
    check(!!center && center.ops[0].name === 'TaskbarAl' && center.ops[0].value === 1 && center.ask && center.status === 'optional' && center.minBuild === 22000 && left.ops[0].value === 0, 'centrar es un ajuste opcional nuevo, mantiene ID y operación izquierda');
    if (center) {
      const pair = [tv(left), tv(center)];
      await emit('tweaks', { items: pair, laptop: false }); await sent();
      await ev(`document.querySelector('[data-select-tweak="taskbar-left"]').click(); document.querySelector('[data-select-tweak="taskbar-center"]').click()`);
      check(await ev(`document.querySelector('[data-select-tweak="taskbar-left"]').getAttribute('aria-pressed') === 'false' && document.querySelector('[data-select-tweak="taskbar-center"]').getAttribute('aria-pressed') === 'true'`), 'alineaciones opuestas no pueden seleccionarse juntas');
      await ev(`document.getElementById('tw-apply').click()`);
      check(await ev(`document.getElementById('ask').open`), 'centrar pide confirmar consecuencias');
      await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
      check((await sent()).some((m) => m.cmd === 'tweaksApply' && m.ids.join() === 'taskbar-center'), 'centrar envía solo el nuevo ID por el flujo con copia');
      await emit('tweaksDone', { results: [{ id: center.id, ok: true }] });
      await emit('tweaks', { items: [tv(left), { ...tv(center), state: 'applied', hasBackup: true }], laptop: false });
      check(await ev(`!document.getElementById('tw-taskbar-left').checked && document.getElementById('tw-taskbar-center').checked`), 'lectura distingue izquierda y centro aplicados');
      await ev(`document.getElementById('tw-taskbar-center').closest('section').scrollIntoView({ block: 'center' })`); await sleep(1500);
      fs.writeFileSync(path.join(outDir, 'barra-aplicada.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await ev(`document.querySelector('[data-select-tweak="taskbar-center"]').click(); document.getElementById('tw-revert').click()`);
      check((await sent()).some((m) => m.cmd === 'tweaksRevert' && m.ids.join() === 'taskbar-center'), 'centrar se deshace por su propio ID y copia');
      await emit('tweaksDone', { results: [{ id: center.id, ok: true }] });
    }
    check(await ev(`!document.getElementById('tw-keep') && !document.getElementById('st-prot') && !!document.getElementById('terms-prot') && !!document.getElementById('pp-box').closest('details')`), 'solo se retira bloque de Ajustes, bienvenida y plan se conservan');
    check(!/en Ajustes/.test(await txt('#terms-prot') + await txt('#terms')), 'bienvenida no remite al bloque retirado');
    await emit('tweaks', { items: [{ ...tv(left), state: 'applied', own: true, hasBackup: false }, { ...tv(center), blocked: 'Protegido' }], laptop: false });
    check(await ev(`document.getElementById('tw-taskbar-left').checked && document.querySelector('[data-select-tweak="taskbar-center"]').disabled`), 'ya lo tenías marcado y ajuste bloqueado no seleccionable');
    await ev(`document.querySelector('[data-select-tweak="taskbar-left"]').click()`);
    check(await ev(`document.getElementById('tw-revert').disabled && document.getElementById('tw-apply').disabled`), 'sin copia propia no permite deshacer un estado previo');
    await emit('tweaks', { items: newCat.map(tv), laptop: false });
    // Interacción directa: no cambia el estado mostrado hasta recibir relectura.
    await emit('tweaks', { items: [{ ...tv(center), state: 'off' }], laptop: false }); await sent();
    await ev(`document.getElementById('tw-taskbar-center').click()`);
    check(await ev(`document.getElementById('ask').open && !document.getElementById('tw-taskbar-center').checked`), 'marcar pide confirmar ask y conserva estado leído');
    await ev(`document.getElementById('ask-no').click()`); await sleep(50);
    check(!(await sent()).some(m => m.cmd === 'tweaksApply'), 'cancelar casilla no aplica');
    await ev(`document.getElementById('tw-taskbar-center').click(); document.getElementById('ask-yes').click()`); await sleep(50);
    check((await sent()).some(m => m.cmd === 'tweaksApply' && m.ids.join() === center.id), 'marcar aplica solo ese ajuste tras consentimiento');
    check(await ev(`document.getElementById('tw-progress').hidden && !document.getElementById('tw-taskbar-center').checked`), 'sin evento no inventa progreso ni estado aplicado');
    await emit('tweaksProgress', { id: center.id, phase: 'apply', completed: 0, total: 1 });
    check(await ev(`!document.getElementById('tw-progress').hidden && document.getElementById('tw-progress').getAttribute('aria-busy') === 'true' && document.getElementById('tw-taskbar-center').disabled`), 'avance broker visible y controles bloqueados durante ejecución');
    await emit('tweaks', { items: [{ ...tv(center), state: 'off' }, { ...tv(left), state: 'off', blocked: 'Protegido' }], laptop: false });
    check(await ev(`document.getElementById('tw-taskbar-center').disabled && document.getElementById('tw-taskbar-left').disabled`), 'relectura durante ejecución mantiene bloqueo');
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    check(await ev(`getComputedStyle(document.getElementById('tw-progress'), '::before').animationName === 'none' && document.getElementById('tw-progress').getAttribute('role') === 'status'`), 'reduced motion quita giro y conserva estado accesible');
    await cdp('Emulation.setEmulatedMedia', { features: [] });
    await emit('tweaksProgress', { id: center.id, phase: 'apply', completed: 1, total: 1 });
    check(!(await txt('#tw-progress')).includes('100'), 'último evento no adelanta porcentaje ni éxito');
    await emit('tweaksDone', { results: [{ id: center.id, ok: false, error: 'fixture' }] });
    check((await txt('#tw-result')).includes('fixture') && await ev(`document.getElementById('tw-progress').hidden`), 'resultado fallido cierra progreso sin fabricar éxito');
    check(await ev(`document.getElementById('tw-taskbar-left').disabled`), 'al terminar conserva bloqueo explicado por protección');
    await emit('tweaks', { items: [{ ...tv(center), state: 'applied', hasBackup: true }], laptop: false }); await sent();
    await ev(`document.getElementById('tw-taskbar-center').click()`);
    check((await sent()).some(m => m.cmd === 'tweaksRevert' && m.ids.join() === center.id), 'desmarcar usa solo copia propia');
    await emit('tweaksDone', { results: [{ id: center.id, ok: true }] });
    await emit('tweaks', { items: [{ ...tv(center), state: 'applied', own: true, hasBackup: false }], laptop: false }); await sent();
    await ev(`document.getElementById('tw-taskbar-center').click()`);
    check(!(await sent()).some(m => m.cmd === 'tweaksRevert') && (await txt('#tw-result')).includes('Sin respaldo') && await ev(`!!document.querySelector('#tw-result [data-open-backups]') && document.getElementById('tw-taskbar-center').checked`), 'sin respaldo explica y ofrece Copias conservando estado');
    await ev(`document.querySelector('#tw-result [data-open-backups]').click()`);
    check(await ev(`!document.getElementById('view-backups').hidden`), 'abre Copias sin restaurar valores inventados');
    await ev(`document.querySelector('.nav[data-view="tweaks"]').click()`);
    const safe = { ...tv(newCat.find(c => c.id === 'long-paths')), ask: null, group: 'Windows', reboot: false };
    await emit('tweaks', { items: [safe, { ...safe, id: 'unsafe-net', group: 'Red' }, { ...safe, id: 'unsafe-security', group: 'Seguridad' }, { ...safe, id: 'unsafe-reboot', reboot: true }, tv(center)], laptop: false }); await sent();
    await ev(`document.getElementById('tw-all').click()`); await sleep(100);
    check(!(await sent()).some(m => m.cmd === 'tweaksApply') && await ev(`document.getElementById('ask').open && document.getElementById('ask-p').textContent.includes('•')`), 'botón superior primero enseña la lista y no aplica nada');
    await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
    check((await sent()).some(m => m.cmd === 'tweaksApply' && m.safeBatch === true && m.ids.join() === safe.id), 'botón superior manda lote seguro explícito sin red seguridad reinicio ni personalización');
    { const ic = newCat.find(c => c.id === 'taskbar-icons');
      await emit('tweaksDone', { results: [{ id: safe.id, ok: true }] });
      await emit('tweaks', { items: [safe, tv(center), { ...tv(ic), state: 'off' }], laptop: false }); await sent();
      await ev(`document.getElementById('tw-all').click()`); await sleep(100);
      const lst = await ev(`document.getElementById('ask-p').textContent`);
      await ev(`document.getElementById('ask-yes').click()`); await sleep(100);
      const m = (await sent()).find(x => x.cmd === 'tweaksApply');
      check(!!m && m.ids.includes('taskbar-icons') && m.ids.includes(safe.id) && !m.ids.includes(center.id) && lst.includes(ic.title),
        'la mejor configuración incluye la barra con solo iconos (enseñada en la lista) y deja fuera otros de aspecto', JSON.stringify(m?.ids)); }
    await emit('tweaksDone', { results: [{ id: safe.id, ok: true }] });
    await emit('tweaks', { items: newCat.map(tv), laptop: false });
    check(await ev(`!!document.querySelector('[data-personalize-tweak="taskbar-center"]')`), 'personalización tiene botón individual separado');
    // Limpieza: sin componentes viejos de Windows Update (WinSxS): Windows los limpia solo; la caché de Optimización sí va marcada
    await emit('cleanScan', [{ id: 'user_temp', name: 'Temporales de usuario', path: 'C:\\T', bytes: 1000, files: 1, care: 'safe', unread: false, later: false },
      { id: 'do_cache', name: 'Caché de Optimización de distribución', path: 'C:\\Windows\\DO', bytes: 5000000, files: 0, care: 'safe', unread: false, later: false }]); await sleep(150);
    const cl = await ev(`(() => { const d = document.querySelector('#targets input[data-id="do_cache"]');
      return { dOn: !!d && d.checked, wsx: /WinSxS|Componentes viejos/.test(document.getElementById('targets').textContent), why: /30 días de siempre/.test(document.documentElement.innerHTML) }; })()`);
    check(cl.dOn && !cl.wsx, 'Limpieza: caché de Optimización marcada y sin fila de componentes viejos (WinSxS)', JSON.stringify(cl));
    // el dueño no quiso «Se mide al limpiar»: si no se puede saber el tamaño, el hueco se queda vacío
    await emit('cleanScan', [{ id: 'win_temp', name: 'Temporales de Windows', path: 'C:\\\\WINDOWS\\\\Temp', bytes: 0, files: 0, care: 'safe', unread: true, later: false },
      { id: 'user_temp', name: 'Temporales de usuario', path: 'C:\\\\T', bytes: 1000, files: 1, care: 'safe', unread: false, later: false }]); await sleep(150);
    const sz = await ev(`(() => { const li = [...document.querySelectorAll('#targets li')].find((x) => /Temporales de Windows/.test(x.textContent));
      const li2 = [...document.querySelectorAll('#targets li')].find((x) => /Temporales de usuario/.test(x.textContent));
      return { vacio: li ? li.querySelector('.size').textContent : null, otro: li2 ? li2.querySelector('.size').textContent : null,
        permiso: li ? /no deja mirar dentro sin permiso/.test(li.textContent) : false, mide: /mide al limpiar/i.test(document.getElementById('targets').textContent) }; })()`);
    check(sz.vacio === '' && !sz.mide && sz.permiso && /KB|MB|GB|bytes/i.test(sz.otro || ''),
      'Limpieza: sin tamaño el hueco va vacío (sin «Se mide al limpiar»), y el que sí se sabe lo sigue mostrando', JSON.stringify(sz));
    await emit('cleanScan', [{ id: 'user_temp', name: 'Temporales de usuario', path: 'C:\\\\T', bytes: 1000, files: 1, care: 'safe', unread: false, later: false },
      { id: 'do_cache', name: 'Caché de Optimización de distribución', path: 'C:\\\\Windows\\\\DO', bytes: 5000000, files: 0, care: 'safe', unread: false, later: false }]); await sleep(150);
    // Limpiar: la animación sale al pulsar y no se corta hasta que llega la medición nueva
    await sent();
    const sc = async () => ev(`(() => { const l = document.querySelector('#view-storage > .scan'); return l ? l.querySelector('strong').textContent : null; })()`);
    await ev(`document.getElementById('run').click()`); await sleep(100);
    const s1 = await sc(); const runMsg = (await sent()).find((m) => m.cmd === 'cleanRun');
    await emit('cleanRun', { freedBytes: 1000, deleted: 1, skipped: 0 }); await sleep(1300);
    const s2 = await sc();
    await emit('cleanScan', [{ id: 'user_temp', name: 'Temporales de usuario', path: 'C:\\T', bytes: 0, files: 0, care: 'safe', unread: false, later: false }]); await sleep(1400);
    const s3 = await sc(); const tot = await ev(`document.getElementById('clean-total').textContent`);
    check(!!runMsg && s1 === 'Limpiando archivos…' && s2 === 'Comprobando que se aplicó…' && s3 === null && /Liberados/.test(tot),
      'Limpiar: animación «Limpiando archivos…» al pulsar, sigue al terminar mientras se mide y se quita con la medición nueva', JSON.stringify({ s1, s2, s3, tot, run: !!runMsg }));
    // Descargas: son archivos de la persona. Sin marcar, dice que va a la Papelera y enseña lo más grande antes de marcar
    const dlScan = [{ id: 'recycle', name: 'Papelera de reciclaje', path: 'Todas las unidades', bytes: 0, files: 0, care: 'care', unread: false, later: false },
      { id: 'downloads', name: 'Descargas de hace más de 30 días', path: 'C:\\Users\\x\\Downloads', bytes: 3000000000, files: 2, care: 'care', unread: false, later: false },
      { id: 'user_temp', name: 'Temporales de usuario', path: 'C:\\T', bytes: 1000, files: 1, care: 'safe', unread: false, later: false }];
    const dlRead = () => ev(`(() => { const c = document.querySelector('#targets input[data-id="downloads"]'); const li = c && c.closest('li'); const top = li ? [...li.querySelectorAll('.clean-top li')] : [];
      return { has: !!c, on: !!c && c.checked, dis: !!c && c.disabled, why: li && li.querySelector('.care-why') ? li.querySelector('.care-why').textContent : '', count: li ? li.querySelector('.path').textContent : '',
        top: top.map((x) => x.textContent), inLabel: !!(li && li.querySelector('label .clean-top')), disp: top.length ? getComputedStyle(top[0]).display : '',
        total: document.getElementById('clean-total').textContent, others: document.querySelectorAll('#targets .clean-top').length }; })()`);
    await emit('cleanScan', dlScan); await sleep(200);
    const dw = await dlRead();
    check(dw.has && !dw.on && !dw.dis && /Papelera/.test(dw.why) && /30 días/.test(dw.why) && /2 archivos y carpetas/.test(dw.count),
      'Limpieza › Descargas: sale sin marcar, con lo de 30 días y que va a la Papelera', JSON.stringify(dw));
    // el dueño no la quiso: la fila dice cuántos archivos son y a dónde van, sin desplegable de «lo más grande»
    check(dw.top.length === 0 && dw.others === 0, 'Limpieza › Descargas: sin la lista de «lo más grande»', JSON.stringify(dw));
    await ev(`(() => { const c = document.querySelector('#targets input[data-id="downloads"]'); c.click(); })()`); await sleep(100);
    const dw2 = await dlRead(); await sent();
    check(dw2.on && dw2.total !== dw.total, 'Limpieza › Descargas: al marcarla entra en la cuenta', JSON.stringify({ a: dw.total, b: dw2.total }));
    await ev(`(() => { document.querySelector('#targets input[data-id="user_temp"]').click(); document.getElementById('run').click(); })()`); await sleep(100);
    const dlMsg = (await sent()).find((m) => m.cmd === 'cleanRun');
    await emit('cleanRun', { freedBytes: 0, deleted: 0, skipped: 0, recycledBytes: 3000000000, recycled: 2 }); await sleep(1300);
    await emit('cleanScan', dlScan); await sleep(1400);
    const dlTot = await ev(`document.getElementById('clean-total').textContent`);
    check(!!dlMsg && JSON.stringify(dlMsg.ids) === '["downloads"]' && /De Descargas, 2 a la Papelera/.test(dlTot) && /cuando la vacíes/.test(dlTot) && !/Liberados/.test(dlTot),
      'Limpieza › Descargas: solo ella marcada, el resultado dice que está en la Papelera y no «Liberados»', JSON.stringify({ ids: dlMsg && dlMsg.ids, dlTot }));
    await emit('cleanRun', { freedBytes: 1000, deleted: 1, skipped: 0, recycledBytes: 3000000000, recycled: 2 }); await sleep(1300);
    await emit('cleanScan', dlScan); await sleep(1400);
    const dlMix = await ev(`(() => { const t = document.getElementById('clean-total'); return { text: t.textContent, spans: t.querySelectorAll('span').length }; })()`);
    check(/^Liberados .*1 archivos.* De Descargas, 2 a la Papelera/.test(dlMix.text) && dlMix.spans === 2,
      'Limpieza › Descargas junto con temporales: lo liberado y lo que fue a la Papelera, cada frase por su lado', JSON.stringify(dlMix));

    check(!newCat.some((c) => /Rainmeter|DisableWpbtExecution|bootux|NoLockScreen\b|86ca1aa0|e88865ea/i.test(JSON.stringify(c))), 'sin instaladores de terceros, sin tocar el arranque ni el menú clásico');
    // Tus juegos: prioridad alta con confirmación; Java y Riot con la casilla apagada y su motivo
    await sent();
    await emit('games', { rig: [], fps: { state: { phase: 'idle', active: false }, history: [] }, latency: null, library: { multiGpu: false, games: [
      { id: '00AA11BB22CC33DD', name: 'Counter-Strike 2', store: 'Steam', exe: 'C:\\S\\cs2.exe', gpu: false, fso: false, cpu: false, cpuNo: null },
      { id: '00AA11BB22CC33DE', name: 'Minecraft', store: 'Minecraft', exe: 'C:\\M\\javaw.exe', gpu: false, fso: false, cpu: false, cpuNo: 'Este juego corre en Java (javaw.exe), igual que cualquier otro programa de Java: la prioridad alta se les pondría a todos. Por eso Vigia no la ofrece.' },
      { id: '00AA11BB22CC33DF', name: 'VALORANT', store: 'Riot', exe: 'C:\\R\\VALORANT-Win64-Shipping.exe', gpu: false, fso: false, cpu: false, cpuNo: 'Las dos opciones de Windows sí, pero la prioridad no: esa se escribe donde el antitrampas de Riot vigila, y no vale arriesgar tu cuenta por un poco de CPU.' }] } }); await sleep(200);
    const gp = await ev(`(() => { const rows = [...document.querySelectorAll('#gl-list li')];
      const box = (i) => [...rows[i].querySelectorAll('label.gl-opt')].find((l) => l.textContent === 'Prioridad alta');
      const cs = box(0), mc = box(1), va = box(2);
      cs.querySelector('input').click();
      return { cs: !!cs, mcDis: mc && mc.querySelector('input').disabled, mcTip: mc && mc.title, va: !!va, vaDis: va && va.querySelector('input').disabled, vaTip: va && va.title, askOpen: document.getElementById('ask').open, askTxt: document.getElementById('ask-p').textContent }; })()`); await sleep(100);
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    const gps = (await sent()).filter((m) => m.cmd === 'gamePrio');
    check(gp.cs && gp.mcDis && /Java/.test(gp.mcTip) && gp.va && gp.vaDis && /antitrampas de Riot vigila/.test(gp.vaTip) && gp.askOpen && /Counter-Strike 2: Windows le dará más procesador/.test(gp.askTxt)
          && gps.length === 1 && gps[0].id === '00AA11BB22CC33DD' && gps[0].on === true,
      'Tus juegos: prioridad alta pide confirmación y manda solo el id; Java y Riot con la casilla apagada y su motivo', JSON.stringify({ gp, gps }));
    // BIOS y drivers: gráficas con su driver, botones solo de las marcas del PC (AMD también por el procesador) e informe en texto
    await ev(`(() => { window.__clip = null; navigator.clipboard.writeText = async (t) => { window.__clip = t; }; document.querySelector('.nav[data-view="bios"]').click(); })()`);
    await emit('bios', { fw: { board: 'MAG B650', vendor: 'MSI', version: '7D75v1Q', maker: 'AMI', date: '2025-01-10', ageMonths: 22, uefi: true, supportUrl: 'https://x' },
      checks: [{ id: 'tpm', level: 'ok', title: 'TPM', detail: 'Activado.', how: null }, { id: 'virt', level: 'warn', title: 'Virtualización', detail: 'Apagada.', how: 'SVM Mode' }],
      gpus: [{ name: 'NVIDIA GeForce RTX 4070', brand: 'nvidia', driver: '32.0.16.2101', date: '2026-10-19' }], disks: [{ name: 'WD_BLACK SN7100 2TB', media: 'SSD', bus: 'NVMe', gb: 2000 }], amdCpu: true }); await sleep(200);
    const bi = await ev(`(() => { const v = document.getElementById('view-bios');
      const rep = [...document.querySelectorAll('#bi-fw button')].find((x) => x.textContent === 'Copiar informe'); rep.click();
      return { card: !!document.getElementById('bi-drv'), txt: v.textContent, b: [...v.querySelectorAll('button')].map((x) => x.textContent), fw: document.getElementById('bi-fw').textContent }; })()`); await sleep(200);
    const clip = await ev('window.__clip || ""'), res = await txt('#bi-result');
    check(!bi.card && !bi.txt.includes('32.0.16.2101') && !bi.b.some((x) => /driver|Drivers/.test(x)) && bi.fw.includes('2.0 TB'),
      'BIOS: sin tarjeta de drivers (los drivers van solo en su sección) y el disco en la lectura', JSON.stringify(bi.b));
    check(/Informe de BIOS y hardware/.test(clip) && clip.includes('Placa: MAG B650') && clip.includes('[!] Virtualización: Apagada. SVM Mode') && clip.includes('NVIDIA GeForce RTX 4070: 32.0.16.2101') && clip.includes('Disco: WD_BLACK') && /Informe copiado/.test(res),
      'BIOS y drivers: «Copiar informe» copia placa, comprobaciones, drivers y discos', clip.slice(0, 300));
    await ev(`window.vigiaI18n.set('en')`); await sleep(300);
    await emit('planDone', { ok: false, message: 'Windows no dejó cambiar el plan de energía.' }); await emit('plans', plans(H)); await sleep(300);
    const en = await txt('#pp-box');
    check(en.includes('Power plan') && en.includes('In use') && en.includes('Use this one') && en.includes('ships with') && !/Sin usar|trae Windows|Cambiar de plan|Windows no dejó/.test(en), 'en inglés, traducida', en.slice(0, 200));
    { const tg = await txt('#tw-groups'); const left = newCat.filter((c) => tg.includes(c.title)); check(left.length === 0, 'ajustes nuevos en en, traducidos', left.map((c) => c.id).join()); }
    for (const lg of ['pt', 'fr', 'de']) { await ev(`window.vigiaI18n.set('${lg}')`); await sleep(200); const t = await txt('#pp-box');
      check(!/Plan de energía|Sin usar|En uso|trae Windows|Cambiar de plan/.test(t), `en ${lg}, traducida`, t.slice(0, 120));
      const tg = await txt('#tw-groups'); const left = newCat.filter((c) => tg.includes(c.title) || tg.includes(c.detail.slice(0, 40)));
      check(left.length === 0, `ajustes nuevos en ${lg}, traducidos`, left.map((c) => c.id).join()); }
    for (const lg of ['en', 'pt', 'fr', 'de']) {
      const dict = JSON.parse(fs.readFileSync(path.join(wwwroot, 'i18n', lg + '.json'), 'utf8').replace(/^\uFEFF/, ''));
      await ev(`window.vigiaI18n.set('${lg}')`);
      await emit('tweaks', { items: [tv(icons), ...protectedItems], laptop: false }); await sleep(250);
      const text = await txt('#tw-groups');
      check([icons.title, icons.detail, icons.ask, 'Por qué no se cambia'].every(key => dict[key] && dict[key] !== key && text.includes(dict[key])), `solo iconos y motivo compacto muestran traducciones completas en ${lg}`);
      check(await ev(`document.querySelectorAll('#tw-groups details.tw-blocked:not([open])').length === 2 && [...document.querySelectorAll('#tw-groups .off-limits input')].every(c => c.disabled)`), `protecciones siguen bloqueadas y plegadas en ${lg}`);
      await ev(`document.getElementById('tw-groups').scrollIntoView({ block: 'start' })`); await sleep(1500);
      fs.writeFileSync(path.join(outDir, `solo-iconos-protecciones-${lg}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
    await ev(`window.vigiaI18n.set('es')`);
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } catch (e) { check(false, 'la prueba terminó', String(e && e.stack || e)); }
  finally { try { ws.close(); } catch {} ch.kill(); }
  const out = results.join('\n') + `\n\nui-pp-test: ${results.length - fails} OK, ${fails} FAIL\n`;
  fs.writeFileSync(path.join(outDir, 'ui-pp.txt'), out); console.log(out); process.exit(fails ? 1 : 0);
})();
