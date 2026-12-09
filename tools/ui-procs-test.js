// Uso: node tools/ui-procs-test.js <chrome.exe> <ruta ABSOLUTA de app/Vigia/wwwroot> <carpeta de salida>
// Prueba de «Lo que más consume» en Chrome headless (sin ventana): no toca Windows ni cierra nada de verdad.
// Comprueba que el botón «Cerrar» sale en TODAS las filas que se pueden cerrar (no solo en las marcadas en
// rojo), que nunca sale en las protegidas, que hace falta pulsar dos veces, y que manda el programa correcto.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
if (!chrome || !wwwroot || !outDir || !path.isAbsolute(wwwroot)) { console.error('uso: ui-procs-test.js <chrome.exe> <wwwroot absoluto> <salida>'); process.exit(2); }
const PORT = 9352;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const row = (o) => ({ name: o.name, exe: o.exe, count: 1, cpu: o.cpu ?? 10, cpuAvg: o.cpu ?? 10, ramGb: 1.5,
  window: o.window !== false, kind: o.kind || 'app', level: o.level || 'ok', why: o.why || null,
  path: o.path === undefined ? `C:\\Programas\\${o.exe}.exe` : o.path, canClose: o.canClose !== false });

// una de cada clase: normal, marcada en rojo, juego, sin ventana y una protegida (canClose false)
const view = { ts: Date.now(), seconds: 30, game: null, top: [
  row({ name: 'Navegador', exe: 'chrome', cpu: 22 }),
  row({ name: 'Grabador', exe: 'obs64', cpu: 41, level: 'warn', why: 'consume más de lo normal' }),
  row({ name: 'Juego', exe: 'cs2', cpu: 55, kind: 'game' }),
  row({ name: 'Actualizador', exe: 'updater', cpu: 8, kind: 'background', window: false }),
  row({ name: 'Antitrampas', exe: 'vgc', cpu: 3, kind: 'windows', canClose: false }),
] };

const scan = `(() => {
  const out = [];
  for (const tr of document.querySelectorAll('#pr-rows tr')) {
    const nombre = tr.querySelector('b')?.textContent.trim();
    const botones = [...tr.querySelectorAll('.pr-acts button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim());
    const iconos = [...tr.querySelectorAll('.pr-acts button')].map((b) => !!b.querySelector('svg'));
    out.push({ nombre, botones, iconos, rojo: tr.className.includes('warn') });
  }
  return out;
})()`;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const prof = path.resolve(outDir, 'chrome-prof-procs'); fs.rmSync(prof, { recursive: true, force: true });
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
    await ev(`document.querySelector('.nav[data-view="monitor"]')?.click()`); await sleep(150);
    await ev(`window.__emit('procs', ${JSON.stringify(view)})`); await sleep(250);

    const filas = await ev(scan);
    check(filas.length === view.top.length, 'se pintan las cinco filas', `pintadas ${filas.length}`);
    const cerrar = (n) => filas.find((f) => f.nombre === n)?.botones.includes('Cerrar');

    check(cerrar('Navegador') === true, 'fila normal (sin marcar): tiene «Cerrar»');
    check(cerrar('Grabador') === true, 'fila marcada en rojo: sigue teniendo «Cerrar»');
    check(cerrar('Juego') === true, 'juego: tiene «Cerrar»');
    check(cerrar('Actualizador') === true, 'proceso sin ventana: tiene «Cerrar»');
    check(cerrar('Antitrampas') === false, 'protegida (canClose false): NO tiene «Cerrar»');
    check(filas.every((f) => f.botones.includes('Ubicación')), 'todas conservan «Ubicación»');
    check(filas.every((f) => f.iconos.every(Boolean)), 'los botones de la fila son iconos, no texto', JSON.stringify(filas.map((f) => f.iconos)));
    const esX = await ev(`(() => { const b = ${'[...document.querySelectorAll(\'#pr-rows tr\')].find((t) => t.querySelector(\'b\')?.textContent.trim() === \'Navegador\').querySelector(\'.pr-acts button:last-child\')'}; return { svg: !!b.querySelector('svg'), texto: b.textContent.trim(), titulo: b.title, etiqueta: b.getAttribute('aria-label'), d: b.querySelector('path')?.getAttribute('d') || '' }; })()`);
    check(esX.svg && esX.texto === '' && /12 12/.test(esX.d), 'cerrar es una x dibujada, sin texto', JSON.stringify(esX));
    check(esX.titulo === 'Cerrar' && esX.etiqueta === 'Cerrar', 'la x dice «Cerrar» al pasar el ratón y para el lector de pantalla', JSON.stringify(esX));

    // foto del estado normal, antes de tocar nada, para revisar la pinta de la fila
    const limpio = await cdp('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, 'procs-limpio.png'), Buffer.from(limpio.data, 'base64'));

    // un solo clic no cierra nada: el botón pide confirmación
    await ev(`window.__sent.length = 0`);
    const fila = (nombre) => `[...document.querySelectorAll('#pr-rows tr')].find((t) => t.querySelector('b')?.textContent.trim() === ${JSON.stringify(nombre)})`;
    const btn = (nombre) => `${fila(nombre)}.querySelector('.pr-acts button:last-of-type')`;
    // el blanco tiene que ser cómodo de acertar, no un icono de 15 px
    const tam = await ev(`(() => { const r = ${btn('Navegador')}.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    check(tam.w >= 32 && tam.h >= 32, 'la x se puede pulsar sin apuntar: al menos 32x32', JSON.stringify(tam));
    await ev(`${btn('Navegador')}.click()`); await sleep(120);
    // la fila protegida deja un candado del mismo tamaño: una x gris parece un botón roto y se intenta pulsar
    const lock = await ev(`(() => { const g = ${fila('Antitrampas')}.querySelector('.pr-acts .pr-lock'); const r = g.getBoundingClientRect();
      return { etiqueta: g.tagName, titulo: g.title, svg: !!g.querySelector('svg'), botones: ${fila('Antitrampas')}.querySelectorAll('.pr-acts button').length, w: Math.round(r.width) }; })()`);
    check(lock.etiqueta === 'SPAN' && lock.svg && lock.botones === 1 && lock.w >= 32, 'protegida: candado en lugar de x, del mismo tamaño y no pulsable', JSON.stringify(lock));
    check(/no se cierra/.test(lock.titulo), 'protegida: el candado explica por qué al pasar el ratón', JSON.stringify(lock));
    const anchos = await ev(`[...document.querySelectorAll('#pr-rows tr')].map((t) => Math.round(t.querySelector('.pr-acts').getBoundingClientRect().width))`);
    check(new Set(anchos).size === 1, 'la columna de botones mide igual en todas las filas', JSON.stringify(anchos));
    let enviado = await ev(`window.__sent.filter((m) => (typeof m === 'string' ? JSON.parse(m) : m).cmd === 'procClose')`);
    check(enviado.length === 0, 'un solo clic no cierra nada', JSON.stringify(enviado).slice(0, 120));
    const texto = await ev(`${btn('Navegador')}.textContent.trim()`);
    check(/Seguro/i.test(texto), 'el botón pide confirmación', texto);
    // lo incómodo de antes: al armar, el «¿Seguro?» ensanchaba la columna y el botón se iba del cursor
    const quieto = await ev(`(() => { const r = ${btn('Navegador')}.getBoundingClientRect(); const c = ${fila('Navegador')}.querySelector('.pr-acts').getBoundingClientRect();
      return { dentro: r.left >= c.left - 1 && r.right <= c.right + 1, cols: [...document.querySelectorAll('#pr-rows .pr-acts')].map((x) => Math.round(x.getBoundingClientRect().width)),
        centro: ${btn('Navegador')} === document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)) }; })()`);
    check(quieto.dentro && new Set(quieto.cols).size === 1 && quieto.centro,
      'al armar, el botón se queda donde estaba: la columna no cambia de ancho y sigue bajo el cursor', JSON.stringify(quieto));

    // el segundo clic sí manda, y manda el programa de esa fila
    await ev(`${btn('Navegador')}.click()`); await sleep(150);
    enviado = await ev(`window.__sent.map((m) => (typeof m === 'string' ? JSON.parse(m) : m)).filter((m) => m.cmd === 'procClose')`);
    check(enviado.length === 1 && enviado[0].exe === 'chrome', 'el segundo clic manda cerrar ese programa', JSON.stringify(enviado));

    // si no confirmas, la x vuelve sola: no se queda armada esperando un clic despistado
    await ev(`${btn('Actualizador')}.click()`); await sleep(120);
    const armado = await ev(`${btn('Actualizador')}.textContent.trim()`);
    await sleep(8300);
    const vuelta = await ev(`(() => { const b = ${btn('Actualizador')}; return { svg: !!b.querySelector('svg'), texto: b.textContent.trim(), titulo: b.title }; })()`);
    check(/Seguro/i.test(armado) && vuelta.svg && vuelta.texto === '' && vuelta.titulo === 'Cerrar', 'si no confirmas, la x vuelve sola a los 8 s', JSON.stringify({ armado, vuelta }));
    enviado = await ev(`window.__sent.map((m) => (typeof m === 'string' ? JSON.parse(m) : m)).filter((m) => m.cmd === 'procClose')`);
    check(enviado.length === 1, 'el que no se confirmó no manda nada', JSON.stringify(enviado));

    // el aviso del juego avisa de que es un juego
    const avisoJuego = await ev(`(() => { const b = ${btn('Juego')}; b.click(); const t = b.textContent.trim(); return t; })()`);
    check(/juego/i.test(avisoJuego), 'en un juego el aviso dice que es un juego', avisoJuego);

    // el aviso tiene que LEERSE: contraste medido sobre los colores que pinta el navegador.
    // se espera a que acabe la transición de 150 ms del fondo; medir antes da el color de partida.
    await sleep(320);
    const lee = await ev(`(() => {
      const b = ${btn('Juego')};
      const cs = getComputedStyle(b);
      // el CSS usa oklch, así que se pasa por un canvas para sacar el rgb de verdad
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = (c) => { const [r, g, bl] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
      let bg = cs.backgroundColor, el = b;
      while (/rgba\\(0, 0, 0, 0\\)|transparent/.test(bg) && el.parentElement) { el = el.parentElement; bg = getComputedStyle(el).backgroundColor; }
      const l1 = lum(cs.color), l2 = lum(bg);
      return { color: cs.color, fondo: bg, ratio: Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 10) / 10 };
    })()`);
    check(lee.ratio >= 4.5, 'el aviso de confirmación se lee (contraste 4.5:1 o más)', `${lee.ratio}:1 texto ${lee.color} sobre ${lee.fondo}`);

    // ---- lo que hacía que cerrar fuese incómodo: la tabla se rehace cada segundo y reordena las filas ----
    // con el ratón dentro, las filas se quedan quietas y solo cambian las cifras
    const revuelto = { ts: Date.now(), seconds: 30, game: null, top: [view.top[4], view.top[3], view.top[2], view.top[1], { ...view.top[0], cpu: 77, ramGb: 9 }] };
    await ev(`(() => { const t = document.querySelector('#pr-rows').closest('table'); t.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false })); })()`);
    const antes = await ev(`[...document.querySelectorAll('#pr-rows tr b')].map((b) => b.textContent.trim())`);
    await ev(`window.__emit('procs', ${JSON.stringify(revuelto)})`); await sleep(200);
    const conRaton = await ev(`(() => ({ orden: [...document.querySelectorAll('#pr-rows tr b')].map((b) => b.textContent.trim()),
      cifra: ${fila('Navegador')}.querySelector('td.num').textContent.trim() }))()`);
    check(JSON.stringify(conRaton.orden) === JSON.stringify(antes), 'con el ratón encima las filas no se mueven de sitio', JSON.stringify(conRaton.orden));
    check(/77/.test(conRaton.cifra), 'con el ratón encima las cifras siguen vivas', conRaton.cifra);

    // armado puesto: un paquete nuevo no te lo quita de debajo del dedo
    await ev(`${btn('Grabador')}.click()`); await sleep(100);
    await ev(`window.__emit('procs', ${JSON.stringify(revuelto)})`); await sleep(200);
    const sigueArmado = await ev(`${btn('Grabador')}.textContent.trim()`);
    check(/Seguro/i.test(sigueArmado), 'la confirmación aguanta aunque lleguen datos nuevos', sigueArmado);

    // solo una fila armada a la vez: armar otra desarma la anterior
    await ev(`${btn('Juego')}.click()`); await sleep(100);
    const dos = await ev(`(() => ({ antes: ${btn('Grabador')}.textContent.trim(), ahora: ${btn('Juego')}.textContent.trim() }))()`);
    check(dos.antes === '' && /Seguro|juego/i.test(dos.ahora), 'solo una fila armada a la vez', JSON.stringify(dos));

    // al sacar el ratón entra el orden nuevo y se desarma lo que quedara a medias
    await ev(`(() => { const t = document.querySelector('#pr-rows').closest('table'); t.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false })); })()`);
    await sleep(200);
    const alSalir = await ev(`(() => ({ orden: [...document.querySelectorAll('#pr-rows tr b')].map((b) => b.textContent.trim()),
      armado: [...document.querySelectorAll('#pr-rows .pr-armed')].length }))()`);
    check(JSON.stringify(alSalir.orden) !== JSON.stringify(antes) && alSalir.armado === 0,
      'al quitar el ratón entra el orden nuevo y no queda ninguna confirmación a medias', JSON.stringify(alSalir));
    const trasTodo = await ev(`window.__sent.map((m) => (typeof m === 'string' ? JSON.parse(m) : m)).filter((m) => m.cmd === 'procClose').length`);
    check(trasTodo === 1, 'en todo el baile solo se cerró lo que se confirmó una vez', String(trasTodo));

    const capture = await cdp('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, 'procs.png'), Buffer.from(capture.data, 'base64'));
    check(errors.length === 0, 'sin errores de JavaScript', errors.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'excepción en la prueba', String(e && e.stack || e)); }
  finally { try { ws && ws.close(); } catch { } ch.kill(); }
  console.log(results.join('\n'));
  console.log(`UI procs OK=${results.length - fails} FAIL=${fails}`);
  process.exit(fails ? 1 : 0);
})();
