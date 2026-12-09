// Uso: node tools/ui-startup-test.js <chrome.exe> <ruta ABSOLUTA de app/Vigia/wwwroot> <carpeta de salida>
// Prueba de «Inicio de Windows» en Chrome headless (sin ventana): no toca el registro ni Windows.
// Comprueba las tres quejas del dueño: que no se esconda nada, que el buscador filtre por nombre,
// y que lo que ya se desinstaló salga marcado (con «Quitar» cuando se puede quitar de verdad).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
if (!chrome || !wwwroot || !outDir || !path.isAbsolute(wwwroot)) { console.error('uso: ui-startup-test.js <chrome.exe> <wwwroot absoluto> <salida>'); process.exit(2); }
const PORT = 9354;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const it = (o) => ({ id: o.id, group: o.group, name: o.name, publisher: o.publisher || 'Alguien S.A.',
  command: o.command || `C:\\Programas\\${o.name}\\${o.name}.exe`, where: o.where || 'Tu usuario',
  enabled: o.enabled !== false, missing: !!o.missing, warning: o.warning || null, keep: !!o.keep, ours: !!o.ours });

// un programa normal, uno apagado, un programa desinstalado (resto), una tarea viva,
// una tarea de un programa borrado (la queja: «salen apps que ya he eliminado») y un servicio.
const lista = [
  it({ id: 'run:HKCU:Discord', group: 'Programas', name: 'Discord' }),
  it({ id: 'run:HKCU:Steam', group: 'Programas', name: 'Steam', enabled: false }),
  it({ id: 'run:HKCU:ViejoTuner', group: 'Programas', name: 'ViejoTuner', missing: true }),
  it({ id: 'task:\\OneDriveUpdate', group: 'Tareas programadas', name: 'OneDriveUpdate', where: 'Tarea' }),
  it({ id: 'task:\\TL Optimizer', group: 'Tareas programadas', name: 'TL Optimizer', missing: true, where: 'Tarea' }),
  it({ id: 'svc:NvTelemetry', group: 'Servicios', name: 'NvTelemetry', where: 'Servicio' }),
  // apps de la Microsoft Store: una encendida y otra que ya no está instalada
  it({ id: 'store:SpotifyAB.SpotifyMusic_zpdnekdrzrea0:Spotify', group: 'Programas', name: 'Spotify Music', where: 'App de la Microsoft Store' }),
  it({ id: 'store:ViejaApp.YaNoEsta_abc123:Tarea', group: 'Programas', name: 'Vieja App', missing: true, where: 'App de la Microsoft Store' }),
];

const scan = `(() => {
  const out = [];
  for (const li of document.querySelectorAll('#su-groups li.row.su')) {
    out.push({
      nombre: li.querySelector('strong')?.textContent.trim(),
      estado: li.querySelector('.state')?.textContent.trim(),
      boton: li.querySelector('button')?.textContent.trim(),
      nota: li.querySelector('.note')?.textContent.trim() || null,
      grupo: li.closest('section')?.querySelector('h2')?.textContent.trim(),
    });
  }
  return out;
})()`;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const prof = path.resolve(outDir, 'chrome-prof-startup'); fs.rmSync(prof, { recursive: true, force: true });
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
    });
    await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
      (() => { const ls = []; window.__sent = [];
        try { localStorage.setItem('vigia-lang', 'es'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
      })();` });
    const url = 'file:///' + path.join(wwwroot, 'index.html').replace(/\\/g, '/');
    await cdp('Page.navigate', { url }); await sleep(1200);
    await ev(`document.querySelector('.nav[data-view="startup"]')?.click()`); await sleep(150);
    await ev(`window.__emit('startup', ${JSON.stringify(lista)})`); await sleep(250);

    // 1. no se esconde nada
    let filas = await scanRows();
    check(filas.length === lista.length, 'pinta TODAS las entradas, también las desinstaladas', `pintadas ${filas.length} de ${lista.length}`);
    const fila = (n) => filas.find((f) => f.nombre === n);
    check(!!fila('ViejoTuner'), 'el programa desinstalado ya no se esconde');
    const sub = await ev(`document.getElementById('su-sub').textContent`);
    check(/8 cosas/.test(sub), 'el subtítulo cuenta lo mismo que la lista', sub);

    // 2. lo que ya no está, marcado y con su botón
    check(fila('ViejoTuner').estado === 'Ya no está', 'programa borrado: estado «Ya no está»', fila('ViejoTuner').estado);
    check(fila('ViejoTuner').boton === 'Quitar', 'programa borrado: botón «Quitar»', fila('ViejoTuner').boton);
    check(/no borra nada tuyo/.test(fila('ViejoTuner').nota || ''), 'programa borrado: explica que quitarlo es seguro');
    check(fila('TL Optimizer').estado === 'Ya no está', 'tarea de un programa borrado: también marcada', fila('TL Optimizer').estado);
    // una tarea cuyo programa ya no existe sí se borra: guarda su XML antes, así que se puede devolver
    check(fila('TL Optimizer').boton === 'Quitar', 'tarea de un programa borrado: botón «Quitar»', fila('TL Optimizer').boton);
    check(/no arranca nada/.test(fila('TL Optimizer').nota || ''), 'tarea borrada: dice que no arranca nada');
    check(/no borra nada tuyo/.test(fila('TL Optimizer').nota || ''), 'tarea borrada: explica que quitarla es seguro');
    check(fila('Discord').estado === 'Arranca' && fila('Discord').boton === 'Apagar', 'programa vivo: sin cambios');
    check(fila('Steam').estado === 'Apagado' && fila('Steam').boton === 'Encender', 'programa apagado: sin cambios');
    check(fila('Discord').nota === null, 'programa vivo: sin nota de resto');
    // una app de la Store que ya no está: no se ofrece quitarla, eso lo limpia Windows
    check(fila('Vieja App').estado === 'Ya no está', 'app de la Store desinstalada: marcada «Ya no está»', fila('Vieja App').estado);
    check(fila('Vieja App').boton !== 'Quitar', 'app de la Store: no se ofrece quitarla', fila('Vieja App').boton);
    check(/Windows limpia esto solo/.test(fila('Vieja App').nota || ''), 'app de la Store: dice que lo limpia Windows', fila('Vieja App').nota);
    check(fila('Spotify Music').grupo === 'Programas' && fila('Spotify Music').boton === 'Apagar', 'app de la Store encendida: va con los programas y se puede apagar', `${fila('Spotify Music').grupo} / ${fila('Spotify Music').boton}`);

    // 3. buscador por nombre
    check(await ev(`!!document.getElementById('su-find')`), 'hay buscador en la pantalla de Inicio');
    await find('disc'); filas = await scanRows();
    check(filas.length === 1 && filas[0].nombre === 'Discord', 'buscar «disc» deja solo Discord', JSON.stringify(filas.map((f) => f.nombre)));
    await find('DISC'); filas = await scanRows();
    check(filas.length === 1, 'da igual mayúsculas o minúsculas', `${filas.length} filas`);
    await find('tarea'); filas = await scanRows();
    check(filas.length === 2 && filas.every((f) => f.grupo === 'Tareas programadas'), 'busca también por dónde vive', JSON.stringify(filas.map((f) => f.nombre)));
    await find('programas\\viejotuner'); filas = await scanRows();
    check(filas.length === 1 && filas[0].nombre === 'ViejoTuner', 'busca dentro del comando', JSON.stringify(filas.map((f) => f.nombre)));
    await find('zzzz'); filas = await scanRows();
    const vacio = await ev(`document.querySelector('#su-groups .empty')?.textContent.trim() || ''`);
    check(filas.length === 0 && /Nada coincide/.test(vacio), 'sin resultados lo dice con palabras', vacio);
    await find(''); filas = await scanRows();
    check(filas.length === lista.length, 'al vaciar el buscador vuelve la lista entera', `${filas.length} filas`);

    // 4. el filtro no rompe los botones: con filtro puesto, el botón manda la entrada correcta
    await find('viejo'); await ev(`window.__sent.length = 0`);
    await ev(`document.querySelector('#su-groups li.row.su button').click()`); await sleep(150);
    const enviado = await ev(`window.__sent.map((m) => (typeof m === 'string' ? JSON.parse(m) : m)).filter((m) => m.cmd === 'startupRemove')`);
    check(enviado.length === 1 && enviado[0].id === 'run:HKCU:ViejoTuner', 'con filtro puesto, «Quitar» manda la entrada correcta', JSON.stringify(enviado));
    await find('');

    const capture = await cdp('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, 'inicio.png'), Buffer.from(capture.data, 'base64'));
    check(errors.length === 0, 'sin errores de JavaScript', errors.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'excepción en la prueba', String(e && e.stack || e)); }
  finally { try { ws && ws.close(); } catch { } ch.kill(); }
  console.log(results.join('\n'));
  console.log(`UI inicio OK=${results.length - fails} FAIL=${fails}`);
  process.exit(fails ? 1 : 0);

  async function scanRows() { return ev(scan); }
  async function find(txt) {
    await ev(`(() => { const i = document.getElementById('su-find'); i.value = ${JSON.stringify(txt)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(120);
  }
})();
