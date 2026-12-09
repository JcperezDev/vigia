// Uso: node tools/ui-simple-games-test.js <chrome.exe> <app/Vigia/wwwroot> <plan.json de --simple-plan> <carpeta de salida> [rig.json de --rig]
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de:
//  - modo simple: todo Ajustes como Sí / No, lo recomendado marcado, y lo que se manda al cambiar respuestas
//  - Juegos: «Tus juegos» (lista simulada) y el desplegable de resolución sin apodos (HD, Full HD, 2K, 4K)
// No toca Windows: el «backend» es este script.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, planFile, outDir, rigFile] = process.argv;   // rigFile (opcional): salida de Vigia.exe --rig
const PORT = 9349;
const real = JSON.parse(fs.readFileSync(planFile, 'utf8').replace(/^\uFEFF/, ''));
// este PC ya tiene casi todo puesto: se añaden dos preguntas simuladas para ver los grupos y el «No» de entrada
const cat = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../app/Vigia/tweaks.json'), 'utf8').replace(/^\uFEFF/, ''));
const iconChoices = ['taskbar-icons', 'taskbar-nogroup'].map(id => {
  const c = cat.find(c => c.id === id);
  return { id, title: c.title, detail: c.detail, stage: 'Más ajustes', reboot: false, on: false, group: c.group, ask: c.ask };
});
const plan = { ...real, choices: [...(real.choices || []).filter(c => !iconChoices.some(x => x.id === c.id)), ...iconChoices,
  { id: 'sim-a', title: 'Ajuste simulado A', detail: 'Solo para la prueba.', stage: 'Rendimiento', reboot: false, on: true, group: 'Grupo simulado', ask: null },
  { id: 'sim-b', title: 'Ajuste simulado B', detail: 'Solo para la prueba.', stage: 'Más ajustes', reboot: true, on: false, group: 'Grupo simulado', ask: 'consecuencia simulada' }] };

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; const timer = setTimeout(() => { pending.delete(i); rej(new Error('CDP timeout: ' + method)); }, 15000); pending.set(i, { res: x => { clearTimeout(timer); res(x); }, rej: e => { clearTimeout(timer); rej(e); } }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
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
    await cdp('Page.navigate', { url }); await sleep(1500);

    // ---------- modo simple ----------
    await sent();
    await ev(`document.querySelector('.nav[data-view="simple"]').click()`); await sleep(300);
    let s = await sent();
    check(s.some((m) => m.cmd === 'bloatList' || m.cmd === 'simplePlan'), 'abrir Modo simple pide lo necesario para el plan', JSON.stringify(s.map((m) => m.cmd)));
    const top = await ev(`[...document.querySelectorAll('#sm-qs > .sm-q b')].map((b) => b.textContent)`);
    check(!top.some((t) => /transparencias|telemetría/i.test(t)), 'transparencias y telemetría ya no son una pregunta suelta (salen ajuste por ajuste)', JSON.stringify(top));
    await emit('simplePlan', plan); await sleep(200);
    const cards = await ev(`[...document.querySelectorAll('#sm-twlist .sm-q')].map((d) => ({ t: d.querySelector('b').textContent, yes: d.querySelector('.seg button[aria-checked="true"]')?.textContent, rec: !!d.querySelector('.st-recommended') }))`);
    check(cards.length === plan.choices.length, `una pregunta por cada ajuste pendiente (${cards.length} de ${plan.choices.length})`);
    const ok = plan.choices.every((c) => { const k = cards.find((x) => x.t === c.title); return k && (k.yes === (c.on ? 'Sí' : 'No')) && k.rec === c.on; });
    check(ok, 'lo recomendado sale en «Sí» con su etiqueta; lo demás en «No»', JSON.stringify(cards));
    const groups = await ev(`[...document.querySelectorAll('#sm-twlist .sm-group')].map((g) => g.textContent)`);
    check(groups.includes('Grupo simulado') && new Set(groups).size === groups.length, 'agrupado como en Ajustes', JSON.stringify(groups));
    check(await ev(`document.querySelector('#sm-twlist .sm-twhead button').disabled`), '«Marcar lo recomendado» apagado si no cambiaste nada');
    check(await ev(`document.querySelector('#sm-twlist .sm-twhead button').hidden`), '«Marcar lo recomendado» ni se ve si no cambiaste nada');
    check(await ev(`(() => { const d = document.querySelector('#sm-twlist .sm-q'), s = d.querySelector('.seg').getBoundingClientRect(), t = d.querySelector('b').getBoundingClientRect(); return s.left > t.left && Math.abs(s.top - t.top) < 12; })()`), 'tarjeta: Sí / No arriba a la derecha, a la altura del título');
    check(await ev(`[...document.querySelectorAll('#sm-qs .sm-sec')].map((h) => h.textContent).join('|')`) === 'Sobre tu PC|Ajustes de Windows', 'Modo simple: dos secciones con el mismo título');
    check(await ev(`document.getElementById('sm-twlist').textContent.includes('Lo que cambia: consecuencia simulada') && document.getElementById('sm-twlist').textContent.includes('pide reiniciar')`), 'avisa la consecuencia y si pide reiniciar');

    // cambiar dos respuestas: A (recomendada) a No, B a Sí
    const clickSeg = (title, label) => ev(`(() => { const d = [...document.querySelectorAll('#sm-twlist .sm-q')].find((x) => x.querySelector('b').textContent === ${JSON.stringify(title)}); [...d.querySelectorAll('.seg button')].find((b) => b.textContent === ${JSON.stringify(label)}).click(); })()`);
    await sent();
    await clickSeg('Ajuste simulado A', 'No'); await sleep(50);
    await clickSeg('Ajuste simulado B', 'Sí'); await sleep(400);
    s = (await sent()).filter((m) => m.cmd === 'simplePlan');
    const last = s.at(-1)?.answers || {};
    check((last.skip || []).includes('sim-a') && (last.extra || []).includes('sim-b'), 'lo que cambias va en skip / extra', JSON.stringify({ skip: last.skip, extra: last.extra }));
    const recs = (real.choices || []).filter((c) => c.on).map((c) => c.id);
    check(!recs.some((x) => (last.skip || []).includes(x)), 'lo recomendado que no tocaste no se salta');
    await emit('simplePlan', plan); await sleep(150);
    check(!(await ev(`document.querySelector('#sm-twlist .sm-twhead button').disabled`)), '«Marcar lo recomendado» se enciende al cambiar algo');
    check(!(await ev(`document.querySelector('#sm-twlist .sm-twhead button').hidden`)), '«Marcar lo recomendado» aparece al cambiar algo');
    await ev(`document.querySelector('#sm-twlist .sm-twhead button').click()`); await sleep(400);
    s = (await sent()).filter((m) => m.cmd === 'simplePlan');
    const back = s.at(-1)?.answers || {};
    check(!(back.skip || []).length && !(back.extra || []).length, 'volver a lo recomendado deja skip y extra vacíos');
    check(!(real.choices || []).some(c => ['desktop-thispc', 'desktop-controlpanel', 'desktop-userfolder'].includes(c.id))
      && !real.stages.some(st => st.tweaks.includes('taskbar-icons')), 'plan real no ofrece escritorio retirado ni marca solo iconos por defecto');
    await emit('simplePlan', plan); await sent();
    await clickSeg(iconChoices[1].title, 'Sí'); await clickSeg(iconChoices[0].title, 'Sí'); await sleep(400);
    const iconsAnswer = (await sent()).filter(m => m.cmd === 'simplePlan').at(-1)?.answers || {};
    check((iconsAnswer.extra || []).includes('taskbar-icons') && !(iconsAnswer.extra || []).includes('taskbar-nogroup'), 'Modo simple no manda los dos destinos opuestos de agrupación');
    check(await ev(`(() => { const row = [...document.querySelectorAll('#sm-twlist .sm-q')].find(d => d.querySelector('b').textContent === ${JSON.stringify(iconChoices[1].title)}); return row.querySelector('.seg [aria-checked="true"]').textContent === 'No'; })()`), 'elegir solo iconos desmarca visualmente No agrupar');
    await ev(`document.querySelector('#sm-twlist .sm-twhead button').click()`); await sleep(300);
    await emit('simplePlan', plan);
    fs.writeFileSync(path.join(outDir, 'view-simple.txt'), await ev(`document.getElementById('view-simple').innerText`));
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'simple.png'), Buffer.from(r.data, 'base64')));
    // «¿por qué solo salen estas?»: lo explica debajo de la lista y lleva a Apps de Windows, ya en la pestaña de apps
    check(await ev(`document.querySelector('.sm-apps .sm-more').textContent.startsWith('Solo salen las que Vigia sabe quitar sin riesgo y tienes instaladas.')`), 'Modo simple: explica por qué solo salen algunas apps');
    await ev(`document.getElementById('sm-more-go').click()`); await sleep(300);
    check(await ev(`!document.getElementById('view-apps').hidden && document.querySelector('#ap-tabs [data-tab="apps"]').getAttribute('aria-checked') === 'true'`), '«Apps de Windows» abre Apps en la pestaña de apps');

    // ---------- Juegos ----------
    await ev(`document.querySelector('.nav[data-view="games"]').click()`); await sleep(300);
    s = await sent();
    check(s.some((m) => m.cmd === 'gamesGet'), 'abrir Juegos pide gamesGet');
    const lib = { multiGpu: true, games: [
      { id: 'a1', name: 'Juego Uno', store: 'Steam', exe: 'C:\\x\\Uno.exe', gpu: false, fso: true, icon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' },
      { id: 'b2', name: 'Juego Dos', store: 'Epic', exe: 'C:\\x\\Dos.exe', gpu: true, fso: false }] };
    const rig = rigFile ? JSON.parse(fs.readFileSync(rigFile, 'utf8').replace(/^\uFEFF/, '')).checks : [];
    await emit('games', { rig, library: lib, fortnite: null, fps: { state: null, history: [] } }); await sleep(200);
    if (rigFile) check(await ev(`document.querySelectorAll('#gm-rig li.finding').length`) === rig.length && rig.length > 0, `«Tu PC para jugar» pinta lo que mide este PC (${rig.length})`);
    const rows = await ev(`[...document.querySelectorAll('#gl-list li.gl-row')].map((li) => ({ n: li.querySelector('strong').textContent, c: [...li.querySelectorAll('input')].map((i) => i.checked) }))`);
    check(rows.length === 2 && rows[0].n === 'Juego Uno' && JSON.stringify(rows[0].c) === '[false,true,false]' && JSON.stringify(rows[1].c) === '[true,false,false]', 'Tus juegos: lista y casillas según Windows (gráfica, pantalla completa, prioridad alta)', JSON.stringify(rows));
    const icos = await ev(`[...document.querySelectorAll('#gl-list li.gl-row .gl-ico')].map((i) => i.tagName + ':' + (i.tagName === 'IMG' ? i.src.slice(0, 22) : i.textContent))`);
    check(JSON.stringify(icos) === '["IMG:data:image/png;base64,","SPAN:J"]', 'logo del juego; sin logo, su inicial', JSON.stringify(icos));
    check(await ev(`[...document.querySelectorAll('#gl-list .gl-opt')].every((l) => l.title.length > 20) && !document.getElementById('gl-gpu-note')`), 'la explicación de cada opción va en su ayuda, no en párrafos');
    await sent();
    await ev(`document.querySelector('#gl-list li.gl-row input').click()`); await sleep(100);
    s = (await sent()).filter((m) => m.cmd === 'gameSet');
    check(s.length === 1 && s[0].id === 'a1' && s[0].what === 'gpu' && s[0].on === true && !JSON.stringify(s[0]).includes('Uno.exe'), 'marcar manda gameSet con el id, sin ruta', JSON.stringify(s));
    await emit('games', { rig: [], library: { multiGpu: false, games: lib.games }, fortnite: null, fps: { state: null, history: [] } }); await sleep(150);
    check(await ev(`document.querySelectorAll('#gl-list li.gl-row')[0].querySelectorAll('input').length === 2 && !document.querySelector('#gl-list li.gl-row').textContent.includes('Gráfica potente')`), 'con una sola gráfica no sale «Gráfica potente» (quedan pantalla completa y prioridad alta)');
    // agregar un juego a mano: el botón abre el explorador (lo hace el backend); la interfaz nunca manda rutas
    await sent();
    await ev(`document.getElementById('gl-add').click()`); await sleep(100);
    s = await sent();
    check(s.length === 1 && s[0].cmd === 'gameAdd' && Object.keys(s[0]).length === 1, '«Agregar juego» manda gameAdd sin ruta', JSON.stringify(s));
    await emit('games', { rig: [], library: { multiGpu: false, games: [...lib.games, { id: 'c3', name: 'Tres', store: 'Agregado por ti', exe: 'D:\\\\Juegos\\\\Tres.exe', gpu: false, fso: false, manual: true }] }, fortnite: null, fps: { state: null, history: [] } }); await sleep(150);
    const btns = await ev(`[...document.querySelectorAll('#gl-list li.gl-row')].map((li) => [...li.querySelectorAll('button')].map((b) => b.textContent))`);
    check(btns.length === 3 && JSON.stringify(btns[0]) === '["Abrir carpeta"]' && JSON.stringify(btns[2]) === '["Abrir carpeta","Quitar"]', 'cada juego: «Abrir carpeta»; solo los agregados a mano: «Quitar»', JSON.stringify(btns));
    await ev(`[...document.querySelectorAll('#gl-list li.gl-row')][2].querySelectorAll('button')[0].click()`); await sleep(80);
    await ev(`[...document.querySelectorAll('#gl-list li.gl-row')][2].querySelectorAll('button')[1].click()`); await sleep(80);
    s = await sent();
    check(s.length === 2 && s[0].cmd === 'gameFolder' && s[0].id === 'c3' && s[1].cmd === 'gameRemove' && s[1].id === 'c3' && !JSON.stringify(s).includes('Tres.exe'), 'abrir carpeta y quitar van por id, sin ruta', JSON.stringify(s));
    await emit('gameDone', { ok: true, message: 'Tres: agregado. Ya puedes aplicarle los ajustes.', lib: true }); await sleep(80);
    check(await ev(`document.getElementById('gl-msg').textContent.startsWith('Tres: agregado') && document.getElementById('gl-msg').classList.contains('ok')`), 'el resultado sale junto a «Tus juegos»');
    // Riot: las dos opciones de Windows sí (son del sistema, no tocan el juego); la prioridad no
    await sent();
    const noPrio = 'Las dos opciones de Windows sí, pero la prioridad no: esa se escribe donde el antitrampas de Riot vigila, y no vale arriesgar tu cuenta por un poco de CPU.';
    await emit('games', { rig: [], library: { multiGpu: true, games: [...lib.games, { id: 'r9', name: 'VALORANT', store: 'Riot', exe: 'D:\\\\Riot\\\\VALORANT\\\\live\\\\ShooterGame\\\\Binaries\\\\Win64\\\\VALORANT-Win64-Shipping.exe', gpu: true, fso: false, cpu: false, cpuNo: noPrio }] }, fortnite: null, fps: { state: null, history: [] } }); await sleep(150);
    const riot = await ev(`(() => { const li = [...document.querySelectorAll('#gl-list li.gl-row')].find((x) => x.querySelector('strong').textContent === 'VALORANT');
      const op = [...li.querySelectorAll('.gl-opt')].map((l) => ({ texto: l.textContent.trim(), marcado: l.querySelector('input').checked, off: l.querySelector('input').disabled, tip: l.title }));
      return { sub: li.querySelector('p.src').textContent, pill: !!li.querySelector('.gl-lock'), op }; })()`);
    check(riot.op.length === 3 && !riot.pill && riot.sub === 'Riot', 'Riot: ya no sale «Sin ajustes», lleva las tres opciones como los demás', JSON.stringify(riot).slice(0, 220));
    const gpuOp = riot.op.find((o) => /Gráfica potente/.test(o.texto)), fsoOp = riot.op.find((o) => /Pantalla completa/.test(o.texto)), cpuOp = riot.op.find((o) => /Prioridad/.test(o.texto));
    check(gpuOp && !gpuOp.off && gpuOp.marcado && fsoOp && !fsoOp.off, 'Riot: gráfica potente y pantalla completa se pueden marcar', JSON.stringify({ gpuOp, fsoOp }));
    check(cpuOp && cpuOp.off && /antitrampas de Riot vigila/.test(cpuOp.tip), 'Riot: la prioridad alta queda apagada y dice por qué al pasar el ratón', JSON.stringify(cpuOp));
    await sent();
    await ev(`[...document.querySelectorAll('#gl-list li.gl-row')].find((x) => x.querySelector('strong').textContent === 'VALORANT').querySelectorAll('.gl-opt input')[1].click()`); await sleep(100);
    const pedido = await sent();
    check(pedido.length === 1 && pedido[0].cmd === 'gameSet' && pedido[0].id === 'r9' && pedido[0].what === 'fso' && pedido[0].on === true && !JSON.stringify(pedido).includes('Shipping'),
      'Riot: el ajuste se pide por id, sin mandar la ruta del juego', JSON.stringify(pedido));
    await ev(`document.getElementById('gl-list').closest('section').scrollIntoView()`); await sleep(150);
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'juegos.png'), Buffer.from(r.data, 'base64')));
    await emit('games', { rig: [], library: { multiGpu: false, games: [] }, fortnite: null, fps: { state: null, history: [] } }); await sleep(150);
    // Optimizar unidades: espacio libre por disco; poco espacio sale marcado
    await emit('optStatus', { scheduled: true, trim: true, volumes: [
      { letter: 'C:', label: 'PickleOS', media: 'SSD', action: 'Recortar (TRIM)', lastRun: 'hace 2 días', lastOp: null, fragmented: null, freeGb: 15.2, totalGb: 476.3 },
      { letter: 'D:', label: 'Disco 2', media: 'HDD', action: 'Desfragmentar', lastRun: 'hace 2 días', lastOp: null, fragmented: 3, freeGb: 600.5, totalGb: 931.5 } ] }); await sleep(150);
    const vols = await ev(`[...document.querySelectorAll('#vols li.vol')].map(li => ({ free: li.querySelector('.col.free dd')?.textContent, low: li.querySelector('.col.free')?.classList.contains('low'), frag: li.querySelector('.col.frag dd')?.textContent }))`);
    check(vols.length === 2 && /^15 GB \(3 %\)$/.test(vols[0].free) && vols[0].low === true, 'Optimizar unidades: C: con poco espacio sale marcado', JSON.stringify(vols[0]));
    check(vols[1] && /^601 GB \(64 %\)$/.test(vols[1].free) && vols[1].low === false && vols[1].frag === '3 %', 'Optimizar unidades: D: con espacio de sobra, sin marca', JSON.stringify(vols[1]));
    check(vols[0] && vols[0].frag === 'Activado' && await ev(`document.querySelector('#vols li.vol .col.frag dt').textContent`) === 'TRIM', 'Optimizar unidades: el SSD enseña si TRIM está activado, no «No aplica»', JSON.stringify(vols[0]));
    check(await ev(`document.getElementById('sched').hidden && !/una vez por semana|suele hacerlo/.test(document.querySelector('.optsec').innerText)`), 'Optimizar unidades: sin los textos de la tarea semanal');
    await emit('optStatus', { scheduled: false, trim: false, volumes: [{ letter: 'C:', label: 'PickleOS', media: 'SSD', action: 'Recortar (TRIM)', lastRun: null, lastOp: null, fragmented: null, freeGb: 300, totalGb: 476.3 }] }); await sleep(100);
    check(await ev(`!document.getElementById('sched').hidden && /apagada/.test(document.getElementById('sched').textContent) && document.querySelector('#vols .col.frag dd').textContent === 'Apagado en Windows'`), 'Optimizar unidades: tarea semanal o TRIM apagados sí se avisa');
    // Salud: un disco mecánico no enseña «Vida restante» ni «Reserva»; «Escrito» sale del SMART 241
    await emit('healthScan', [{ number: 1, model: 'ST2000DM008-2FR102', media: 'HDD', bus: 'SATA', sizeGb: 2000, letters: ['D:'], level: 'info', verdict: 'Saludable, con detalles', issues: [], temp: 35, warnTemp: null, lifePct: null, availableSpare: null, spareThreshold: null, powerOnHours: 10398, powerCycles: 2508, writtenTb: 15.36, readTb: 40.1, attributes: [] },
      { number: 0, model: 'NVMe X', media: 'SSD', bus: 'NVMe', sizeGb: 1000, letters: ['C:'], level: 'ok', verdict: 'Saludable', issues: [], temp: 40, warnTemp: 80, lifePct: 99, availableSpare: 100, spareThreshold: 10, powerOnHours: 100, powerCycles: 10, writtenTb: 2.5, readTb: 3, attributes: [] }]); await sleep(150);
    const hc = await ev(`[...document.querySelectorAll('#health-list .hcard')].map((c) => c.querySelector('.stats').innerText)`);
    check(hc.length === 2 && !/Vida restante|Reserva|No aplica/.test(hc[0]) && /Escrito\s*15[.,]4 TB/.test(hc[0]), 'salud: HDD sin «No aplica» y con lo escrito', JSON.stringify(hc[0]));
    check(/Vida restante\s*99 %/.test(hc[1]) && /Reserva/.test(hc[1]), 'salud: el NVMe sigue con vida y reserva', JSON.stringify(hc[1]));
    // Salud: los detalles SMART van plegados (se abren con clic); un disco que pide vigilarlo los enseña abiertos
    const crc = { id: 199, name: 'Contador de transmisión (CRC)', raw: 2, level: 'info', hint: 'Contador histórico de transmisión SATA. No demuestra daño, desgaste ni una causa por sí solo.' };
    const hddInfo = { number: 1, model: 'HDD Info', media: 'HDD', bus: 'SATA', sizeGb: 2000, letters: ['D:'], level: 'info', verdict: 'Saludable, con detalles', issues: [], temp: 35, warnTemp: null, lifePct: null, availableSpare: null, spareThreshold: null, powerOnHours: 1, powerCycles: 1, writtenTb: 1, readTb: 1,
      attributes: [{ id: 5, name: 'Sectores reasignados', raw: 0, level: 'ok', hint: '' }, crc] };
    const hddWarn = { ...hddInfo, number: 2, model: 'HDD Warn', letters: ['E:'], level: 'warn', verdict: 'Vigilar', attributes: [{ id: 5, name: 'Sectores reasignados', raw: 8, level: 'warn', hint: 'El disco ya reemplazó sectores dañados. Si sube, haz copia de seguridad.' }] };
    await ev(`document.querySelector('.nav[data-view="health"]').click()`); await sleep(300);
    check(await ev(`document.getElementById('view-health').checkVisibility()`), 'salud: la pantalla se ve (para medir lo plegado)');
    await emit('healthScan', [hddInfo, hddWarn]); await sleep(150);
    const hdState = () => ev(`[...document.querySelectorAll('#health-list .hcard')].map((c) => { const d = c.querySelector('details.hdet'); return d ? { open: d.open, attrs: !!d.querySelector('.attrs'), notes: !!d.querySelector('.issues'), sum: d.querySelector('summary').textContent, vis: c.querySelector('.attrs').checkVisibility(), outside: !!c.querySelector(':scope > .attrs, :scope > .issues') } : null; })`);
    let hs = await hdState();
    check(hs[0] && !hs[0].open && !hs[0].vis && hs[0].attrs && hs[0].notes && !hs[0].outside && hs[0].sum === 'Detalles', 'salud: detalles SMART plegados por defecto (sectores y nota del CRC no se ven sin clic)', JSON.stringify(hs[0]));
    check(hs[1] && hs[1].open && hs[1].vis, 'salud: con un disco a vigilar los detalles salen abiertos (la alerta no se esconde)', JSON.stringify(hs[1]));
    await ev(`document.querySelector('#health-list .hcard details.hdet summary').click()`); await sleep(80);
    hs = await hdState();
    check(hs[0].open && hs[0].vis, 'salud: con un clic se despliegan', JSON.stringify(hs[0]));
    await emit('healthScan', [hddInfo, hddWarn]); await sleep(150);
    hs = await hdState();
    check(hs[0].open && hs[0].vis, 'salud: al volver a escanear se respeta lo que abriste', JSON.stringify(hs[0]));
    await ev(`document.querySelector('.nav[data-view="games"]').click()`); await sleep(300);
    check(await ev(`document.getElementById('gl-list').textContent.includes('No encontré juegos')`), 'sin juegos: lo dice');

    // resolución: solo números
    const modes = [{ width: 1280, height: 720, hz: 60 }, { width: 1920, height: 1080, hz: 144 }, { width: 2560, height: 1440, hz: 144 }, { width: 3840, height: 2160, hz: 60 }];
    await emit('display', { native: modes[1], current: modes[1], options: modes,
      extra: [{ width: 1440, height: 1080 }] }); await sleep(200);
    const opts = await ev(`[...document.querySelectorAll('#ds-mode option')].map((o) => o.textContent)`);
    check(opts.length > 0 && !opts.some((t) => /\b(HD|Full HD|2K|4K)\b/.test(t)), 'el desplegable de resolución no lleva HD / Full HD / 2K / 4K', JSON.stringify(opts));

    // Hz: se eligen entre los que da la pantalla a esa resolución, nunca uno inventado
    const rates = { '1280x720': [240, 144, 60], '1920x1080': [240, 144, 120, 60], '2560x1440': [144, 120], '3840x2160': [60], '1440x1080': [144] };
    await emit('display', { native: modes[2], current: modes[2], options: modes, extra: [{ width: 1440, height: 1080, hz: 144 }], rates }); await sleep(200);
    const hzOf = async () => ev(`(() => { const s = document.getElementById('ds-hz'); return { v: s.value, hidden: s.hidden, li: [...s.options].map((o) => o.textContent) }; })()`);
    await ev(`(() => { const s = document.getElementById('ds-mode'); s.value = '1920x1080'; s.dispatchEvent(new Event('change')); })()`); await sleep(120);
    let hz = await hzOf();
    check(hz.li.join(',') === '240 Hz,144 Hz,120 Hz,60 Hz' && !hz.hidden, 'Hz: salen los de esa resolución, de más a menos', JSON.stringify(hz));
    await ev(`(() => { const s = document.getElementById('ds-mode'); s.value = '3840x2160'; s.dispatchEvent(new Event('change')); })()`); await sleep(120);
    hz = await hzOf();
    check(hz.hidden && hz.li.join(',') === '60 Hz', 'Hz: con una sola frecuencia el desplegable se esconde (no hay nada que elegir)', JSON.stringify(hz));
    await ev(`(() => { const s = document.getElementById('ds-mode'); s.value = '2560x1440'; s.dispatchEvent(new Event('change')); })()`); await sleep(120);
    hz = await hzOf();
    check(hz.li.join(',') === '144 Hz,120 Hz' && hz.v === '144', 'Hz: al cambiar de resolución se ajustan a lo que esa resolución permite', JSON.stringify(hz));
    await sent();
    await ev(`(() => { const s = document.getElementById('ds-hz'); s.value = '120'; s.dispatchEvent(new Event('change')); document.getElementById('ds-apply').click(); })()`); await sleep(200);
    { const msgs = await sent();
      check(msgs.some((m) => m.cmd === 'displayStretch' && m.w === 2560 && m.h === 1440 && m.hz === 120), 'Hz: «Aplicar» manda la resolución y los Hz elegidos', JSON.stringify(msgs)); }
    { // foto de la tarjeta con el desplegable de Hz, tal como la ve el dueño
      const c = await ev(`(() => { const b = document.getElementById('ds-box').getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, width: b.width, height: b.height, scale: 1 }; })()`);
      fs.writeFileSync(path.join(outDir, 'resolucion-hz.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: c })).data, 'base64')); }
    // ranura de la tarjeta gráfica (ancho PCIe): sale la fila con su explicación y sin botón (no hay nada que Vigia pueda cambiar)
    await emit('games', { rig: [
      { key: 'pcie', level: 'info', title: 'Ranura de la tarjeta gráfica', detail: 'Tu GeForce RTX 4070 Ti SUPER trabaja a x8 y admite x16: usa la mitad de las líneas. En la mayoría de juegos se nota poco.', how: 'Suele pasar si está en la segunda ranura larga, si un SSD M.2 comparte líneas con la primera (lo dice el manual de la placa) o si va con un cable alargador. Con el PC apagado y desenchufado, pásala a la ranura larga más cercana al procesador.', fix: null },
      { key: 'pcie', level: 'warn', title: 'Ranura de la tarjeta gráfica', detail: 'Tu Radeon RX 7600 trabaja a x4 y admite x8: le llega una parte pequeña de las líneas y pierdes FPS.', how: 'Apaga el PC y desenchúfalo, saca la tarjeta y encájala hasta que haga clic en la ranura larga más cercana al procesador. Si sigue igual, mira en el manual de la placa si un SSD M.2 u otra tarjeta comparte líneas con esa ranura.', fix: null }],
      library: { multiGpu: false, games: [] }, fortnite: null, fps: { state: null, history: [] } }); await sleep(150);
    { const r = await ev(`(() => { const li = [...document.querySelectorAll('#gm-rig li.finding')]; return { n: li.length, info: li[0]?.classList.contains('lv-info'), warn: li[1]?.classList.contains('lv-warn'), t: li.map((x) => x.innerText).join(' | '), btn: document.querySelectorAll('#gm-rig button').length, pill: document.getElementById('gm-rig-sum').textContent, hidden: document.getElementById('gm-rig-sum').hidden }; })()`);
      check(r.n === 2 && r.info && r.warn && /x8 y admite x16/.test(r.t) && /SSD M\.2 comparte líneas/.test(r.t) && /x4 y admite x8/.test(r.t) && r.btn === 0, 'ranura de la gráfica: x8 sale como sugerencia y x4 como aviso, con el porqué y sin botón', JSON.stringify(r));
      check(r.pill === '1 cosa por aprovechar' && !r.hidden, 'ranura de la gráfica: solo el aviso (x4) cuenta como cosa por aprovechar', r.pill);
      const c = await ev(`(() => { const b = document.getElementById('gm-rig').closest('section, .card, div').getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, width: b.width, height: b.height, scale: 1 }; })()`);
      fs.writeFileSync(path.join(outDir, 'ranura.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: c })).data, 'base64')); }
    await emit('games', { rig: [], library: { multiGpu: false, games: [] }, fortnite: null, fps: { state: null, history: [] } }); await sleep(100);
    fs.writeFileSync(path.join(outDir, 'view-games.txt'), await ev(`document.getElementById('view-games').innerText`));

    // ---------- Monitor: valores de este PC (Ryzen 9 9900X, DDR5-6000 con EXPO) leídos por el servicio, sin permisos ----------
    const snap = (ram, extra = {}) => ({ ts: Date.now(), elevated: false, sensorService: true, notes: [],
      cpu: { name: 'AMD Ryzen 9 9900X 12-Core Processor', cores: 12, threads: 24, clockGhz: 5.27, load: 3, temp: 55.9 },
      gpu: { name: 'NVIDIA GeForce RTX 4070 Ti SUPER', load: 1, temp: 34, clockMhz: 2805, vramUsedGb: 0.8, vramTotalGb: 16 },
      ram: { usedGb: 7.8, totalGb: 30.9, speedMts: 6000, type: 'DDR5', cl: null, latencyNs: null, temp: 37.8, profile: false, ...ram },
      drives: [{ letter: 'C:', label: 'PickleOS', usedGb: 216.9, freeGb: 712, totalGb: 929, temp: 36, model: 'CT1000T500SSD8' }], ...extra });
    await emit('telemetry', snap({ profile: true, cl: 30 })); await sleep(200);
    const mon = await ev(`({ cpu: document.getElementById('cpu-temp').textContent, lat: document.getElementById('ram-lat').textContent, latT: document.getElementById('ram-lat').title,
      rt: document.getElementById('ram-temp').textContent, priv: document.getElementById('privilege').hidden })`);
    check(/56/.test(mon.cpu) && !/N\/D/.test(mon.cpu), 'Monitor: grados del procesador del servicio, sin permisos', mon.cpu);
    check(mon.lat === 'CL30' && /EXPO\/XMP/.test(mon.latT), 'RAM con EXPO: CL del perfil (CL30), no un «CL50» de fábrica', JSON.stringify(mon));
    await emit('telemetry', snap({ profile: true, cl: null })); await sleep(200);
    check(await ev(`document.getElementById('ram-lat').textContent === 'N/D' && /BIOS/.test(document.getElementById('ram-lat').title)`), 'RAM con EXPO sin un CL único: N/D con el motivo');
    check(/38/.test(mon.rt), 'Monitor: grados de la RAM del servicio', mon.rt);
    check(mon.priv === true, 'con el servicio no sale «Ejecuta como administrador»');
    await emit('telemetry', snap({ profile: false, cl: 40, latencyNs: 16.7 })); await sleep(200);
    check(await ev(`document.getElementById('ram-lat').textContent`) === '≈ CL40', 'RAM a velocidad JEDEC: CL calculado');
    await emit('telemetry', snap({ profile: false, temp: null }, { sensorService: false, sensorRepair: true })); await sleep(200);
    check(await ev(`document.getElementById('ram-lat').textContent === 'N/D' && document.getElementById('ram-temp').textContent.includes('N/D') && !document.getElementById('privilege').hidden && /Reparar/.test(document.getElementById('privilege').textContent) && !/administrador/i.test(document.getElementById('privilege').textContent)`),
      'sin servicio ni permisos: N/D (nunca 0) y se ofrece «Reparar», nunca «ejecuta como administrador»');

    // ---------- Equipo: datos reales de este PC (--hw-dump), perfiles con tRCD/tRP/tRAS simulados ----------
    const hwData = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'out', 'hw', 'hw2.json'), 'utf8'));
    hwData.profiles = hwData.profiles.map((p) => (p.name.endsWith('1') ? { ...p, trcd: 36, trp: 36, tras: 76 } : p));
    await ev(`document.querySelector('.nav[data-view="hw"]').click()`); await sleep(150);
    check((await sent()).some((m) => m.cmd === 'hwGet'), 'equipo: al abrir la vista pide hwGet');
    await emit('hw', hwData); await sleep(150);
    const hwText = () => ev(`document.getElementById('hw-body').innerText`);
    const tab = async (k) => { await ev(`document.querySelector('#hw-tabs button[data-tab="${k}"]').click()`); await sleep(80); return hwText(); };
    let ht = await hwText();
    check(/9900X/.test(ht) && /AM5/.test(ht) && /AVX-512F/.test(ht) && /12 × 48 KB/.test(ht) && /2 × 32 MB/.test(ht), 'equipo: procesador, zócalo, instrucciones y cachés', ht.slice(0, 300));
    ht = await tab('board');
    check(/B650 TOMAHAWK/.test(ht) && /1\.R3/.test(ht), 'equipo: placa y BIOS', ht.slice(0, 200));
    ht = await tab('mem');
    check(/Dos \(dual\)/.test(ht) && /6000 MT\/s/.test(ht) && /30-36-36-76 \((EXPO|XMP) 1\)/.test(ht), 'equipo: memoria en dos canales, 6000 MT/s, timings del perfil activo', ht.slice(0, 400));
    check(!/perfil guardado en la RAM|Windows no deja ver los nuevos/.test(ht), 'equipo: memoria sin la nota larga de los timings', ht.slice(0, 600));
    await emit('hw', { ...hwData, modules: hwData.modules.map((m) => ({ ...m, maker: 'Team Group Inc', chips: 'SK Hynix' })) }); await sleep(100);
    ht = await tab('mem');
    check(/Fabricante\s*Team Group Inc/.test(ht) && /Chips\s*SK Hynix/.test(ht), 'equipo: fabricante y chips leídos del SPD', ht.slice(0, 600));
    await emit('hw', hwData); await sleep(100);
    ht = await tab('mem');
    check(!/Chips/.test(ht), 'equipo: sin dato de chips, no sale la fila', ht.slice(0, 600));
    ht = await tab('spd');
    check(!/Leído de la propia RAM/.test(ht), 'equipo: SPD sin la nota de «Leído de la propia RAM»', ht.slice(0, 600));
    check(/EXPO 2/.test(ht) && /5600 MT\/s/.test(ht) && /40-\?-\?-\?/.test(ht) && /CL40/.test(ht) && /JEDEC/.test(ht), 'equipo: SPD con perfiles; lo no leído sale «?», nunca un número', ht.slice(0, 400));
    await emit('hw', { ...hwData, profiles: [], jedec: [], spdWhy: 'Esta versión no trae Sensores de Vigia.' }); await sleep(100);
    ht = await hwText();
    check(/no trae Sensores/.test(ht) && !/MT\/s/.test(ht), 'equipo: sin SPD, el motivo y nada inventado', ht);
    ht = await tab('mem');
    check(/Timings\s*N\/D/.test(ht), 'equipo: sin perfil, timings N/D', ht.slice(0, 400));
    ht = await tab('gpu');
    check(/4070 Ti SUPER/.test(ht) && /16 GB/.test(ht), 'equipo: gráfica con su memoria de vídeo', ht.slice(0, 300));
    ht = await tab('bench');
    check(/Todavía no has medido/.test(ht), 'equipo: velocidad sin medir lo dice');
    await sent();
    await ev(`[...document.querySelectorAll('#hw-body button')].find((b) => /Medir/.test(b.textContent)).click()`); await sleep(80);
    check((await sent()).some((m) => m.cmd === 'hwBench'), 'equipo: «Medir ahora» manda hwBench (solo al pulsar)');
    await emit('hwBench', { error: 'Cierra el juego para medir: compartiría el procesador y el resultado no valdría.' }); await sleep(80);
    check(/Cierra el juego/.test(await hwText()), 'equipo: con juego abierto no mide y lo explica');
    await emit('hwBench', { done: {}, history: [{ at: '2026-10-31T20:00:00Z', cpu: 'x', threads: 24, single: 512.3, multi: 9876.5, seconds: 3 }] }); await sleep(80);
    ht = await hwText();
    check(/Un hilo\s*512 puntos/.test(ht) && /Todo el procesador\s*9\D?877 puntos\s*los 24 hilos/.test(ht) && !/FPS|M\/s/.test(ht), 'equipo: dos cifras grandes en puntos, sin FPS ni M/s', ht);
    check(!/vez anterior/.test(ht) && !(await ev(`!!document.querySelector('#hw-body .hb-hist')`)), 'equipo: con una sola medición no compara ni enseña historial');
    // la más nueva va al final del historial; +12 % en un núcleo y −2 % (ruido) en todos
    await emit('hwBench', { done: {}, history: [{ at: '2026-10-31T20:00:00Z', cpu: 'x', threads: 24, single: 512.3, multi: 9876.5, seconds: 3 }, { at: '2026-11-01T20:00:00Z', cpu: 'x', threads: 24, single: 573.8, multi: 9680.1, seconds: 3 }] }); await sleep(80);
    ht = await hwText();
    check(/12 % más que la vez anterior/.test(ht) && (await ev(`document.querySelector('#hw-body .hb-delta.up') !== null`)), 'equipo: subida clara en verde con su porcentaje', ht);
    check(/Igual que la vez anterior/.test(ht) && !/−2 %/.test(ht), 'equipo: menos de un 5 % se toma como igual, no como bajada', ht);
    check(/Mediciones anteriores \(1\)/.test(ht) && !(await ev(`document.querySelector('#hw-body .hb-hist').open`)), 'equipo: el historial va plegado');

    // Modo simple en medio: se compara con la medición de antes del Modo simple, no con la anterior
    const r0 = { at: '2026-10-30T20:00:00Z', cpu: 'x', threads: 24, single: 500, multi: 10000, seconds: 3 };
    const r1 = { at: '2026-10-31T20:00:00Z', cpu: 'x', threads: 24, single: 900, multi: 10000, seconds: 3 };
    const r2 = { at: '2026-11-01T22:00:00Z', cpu: 'x', threads: 24, single: 560, multi: 10100, seconds: 3 };
    await emit('hw', { ...hwData, bench: [r0, r1, r2], simpleAt: '2026-11-01T12:00:00Z' }); await sleep(100);
    ht = await tab('bench');
    check(/38 % menos que antes del Modo simple/.test(ht) && /Igual que antes del Modo simple/.test(ht) && !/vez anterior/.test(ht) && /antes del Modo simple \(/.test(ht), 'equipo: tras el Modo simple compara con la medición de antes (no con la anterior)', ht);
    check(/la mayoría de ajustes no la cambian/.test(ht), 'equipo: dice que esta prueba mide el procesador y casi ningún ajuste la cambia', ht);
    await emit('hw', { ...hwData, bench: [r0, r1], simpleAt: '2026-11-01T12:00:00Z' }); await sleep(100);
    ht = await tab('bench');
    check(/Aplicaste el Modo simple el .*Mide otra vez/.test(ht), 'equipo: Modo simple aplicado sin medir después: pide medir otra vez', ht);
    await emit('hw', { ...hwData, bench: [r2], simpleAt: '2026-11-01T12:00:00Z' }); await sleep(100);
    ht = await tab('bench');
    check(/No mediste antes del Modo simple/.test(ht), 'equipo: sin medición de antes lo dice, sin inventar comparación', ht);
    await emit('simpleDone', { ok: true, applied: 3, already: 0, failed: 0, appsRemoved: 0, cleanedMb: 0, freedMb: 0, needsReboot: false, problems: [] }); await sleep(80);
    check(await ev(`!document.getElementById('sm-speed').hidden`), 'modo simple: al terminar con cambios ofrece «Comparar la velocidad»');
    await ev(`document.getElementById('sm-speed').click()`); await sleep(120);
    check(await ev(`!document.getElementById('view-hw').hidden && document.querySelector('#hw-tabs button[data-tab="bench"]').getAttribute('aria-selected') === 'true'`), 'modo simple: «Comparar la velocidad» abre Equipo › Velocidad');
    await emit('simpleDone', { ok: true, applied: 0, already: 5, failed: 0, appsRemoved: 0, cleanedMb: 0, freedMb: 0, needsReboot: false, problems: [] }); await sleep(80);
    check(await ev(`document.getElementById('sm-speed').hidden`), 'modo simple: sin cambios no ofrece comparar');
    { const r = await ev(`(() => { const b = document.querySelector('#hw-body .hb').getBoundingClientRect(); return { x: b.x, y: b.y + scrollY, width: b.width, height: b.height, scale: 1 }; })()`);
      fs.writeFileSync(path.join(outDir, 'velocidad.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: r })).data, 'base64')); }
    fs.writeFileSync(path.join(outDir, 'view-hw.txt'), ht);

    check(!errors.length, 'sin errores de JavaScript', errors.slice(0, 5).join(' | '));
  } catch (e) { check(false, 'excepción', e.message); }
  finally {
    try { ws?.close(); } catch { /* */ }
    ch.kill();
    console.log(results.join('\n'));
    console.log(`\nOK=${results.length - fails} FAIL=${fails}`);
    fs.writeFileSync(path.join(outDir, 'resultado.txt'), results.join('\n'));
    process.exitCode = fails ? 1 : 0;
  }
})();
