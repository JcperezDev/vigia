// Uso: node tools/landing-dl-test.js <chrome.exe> <landing> <carpeta de salida>
// Prueba en Chrome headless de cómo se instala desde la web: el comando es lo principal (se copia entero, cabe en escritorio y
// en móvil, está en los 5 idiomas) y el .exe queda como enlace. Al pulsar ese enlace sale el aviso en los 5 idiomas con los
// botones de Windows de ese idioma; se cierra solo y con la ×. La descarga se corta en el propio navegador (no se baja nada).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const [, , chrome, site, outDir] = process.argv;
const PORT = 9357, WEB = 9358;
let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  const f = path.join(path.resolve(site), u);
  if (!f.startsWith(path.resolve(site)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
const WANT = { es: ['Descarga iniciada', 'Más información', 'Ejecutar de todas formas'], en: ['Download started', 'More info', 'Run anyway'], pt: ['Download iniciado', 'Mais informações', 'Executar assim mesmo'], fr: ['Téléchargement lancé', 'Informations complémentaires', 'Exécuter quand même'], de: ['Download gestartet', 'Weitere Informationen', 'Trotzdem ausführen'] };
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise((r) => srv.listen(WEB, '127.0.0.1', r));
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { tgt = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'); } catch { /* arrancando */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
    await cdp('Page.navigate', { url: `http://127.0.0.1:${WEB}/` }); await sleep(1500);
    // el enlace no llega a salir: se cambia por «#» solo en la prueba, para no descargar nada
    await ev(`document.querySelectorAll('a[href$="/Vigia-Setup.exe"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()))`);
    check(await ev(`!document.getElementById('dl-toast')`), 'sin pulsar, no hay aviso');
    // --- el comando, la forma principal
    const CMD = 'powershell -c "irm https://vigiaos.vercel.app/install.ps1 | iex"';
    const K = { es: ['Pega esto en una terminal', 'Instalar', 'Descargar instalador'], en: ['Paste this in a terminal', 'Install', 'Download installer'], pt: ['Cole isto em um terminal', 'Instalar', 'Baixar instalador'], fr: ['Collez ceci dans un terminal', 'Installer', 'Télécharger l’installateur'], de: ['Dies in ein Terminal einfügen', 'Installieren', 'Installer herunterladen'] };
    check(fs.existsSync(path.join(site, 'install.ps1')) && await ev(`fetch('install.ps1').then((r) => r.text()).then((x) => x.includes('Vigia-Setup.exe') && x.includes('Get-FileHash'))`), 'install.ps1 se sirve desde la raíz de la web');
    check(await ev(`document.getElementById('install-cmd').textContent`) === CMD, 'el comando escrito es el de la web', CMD);
    check(await ev(`(() => { const c = document.getElementById('install-cmd'), e = document.querySelectorAll('a[href$="/Vigia-Setup.exe"]'); return e.length === 1 && e[0].classList.contains('dl-alt') && !!(c.compareDocumentPosition(e[0]) & Node.DOCUMENT_POSITION_FOLLOWING) && c.closest('.cta') === e[0].closest('.cta'); })()`), 'las dos formas juntas: primero el comando, después un solo enlace al .exe');
    check(await ev(`(() => { const b = document.querySelector('.cmd-cp').getBoundingClientRect(), a = document.querySelector('a.dl-alt').getBoundingClientRect(); const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor; return bg('.cmd-cp') === 'rgb(233, 180, 90)' && bg('a.dl-alt') === 'rgba(0, 0, 0, 0)' && b.top < a.top && b.height >= 44; })()`), 'el botón con color es «Copiar» el comando; el .exe es un enlace sin fondo, debajo');
    check(await ev(`(() => { const a = document.querySelector('a.dl-alt').getBoundingClientRect(), g = document.querySelector('.cta a.gh:not(.dl-alt)').getBoundingClientRect(); return Math.abs(a.top - g.top) < 2 && g.left > a.right; })()`), 'escritorio: el enlace al .exe y el de GitHub van en la misma fila');
    check(await ev(`(() => { const a = document.querySelector('a.top-dl'); return a.getAttribute('href') === '#instalar' && !!document.getElementById('instalar').querySelector('#install-cmd'); })()`), '«Instalar» de arriba lleva al comando');
    check(await ev(`(() => { const a = document.querySelector('#seguro a.see-script'); return !!a && a.getAttribute('href') === 'install.ps1' && !document.querySelector('.cta a[href="install.ps1"]'); })()`), 'el enlace para leer el script está en «seguro», no en la cabecera');
    check(await ev(`(() => { const p = document.querySelector('.cmd-how'), q = [...(() => { const r = document.createRange(); r.selectNodeContents(p); return r.getClientRects(); })()]; return new Set(q.map((x) => Math.round(x.top))).size === 1 && !p.querySelector('a'); })()`), 'escritorio: bajo el comando queda una sola línea de ayuda');
    // líneas del comando y si alguna se sale de la caja o queda debajo del botón
    const lay = `(() => { const c = document.getElementById('install-cmd'), b = c.nextElementSibling.getBoundingClientRect(), box = c.parentElement.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(c); const q = [...r.getClientRects()]; return { lines: new Set(q.map((x) => Math.round(x.top))).size, ok: q.length > 0 && q.every((x) => x.left >= box.left && x.right <= box.right + 1 && !(x.right > b.left + 1 && x.left < b.right - 1 && x.bottom > b.top + 1 && x.top < b.bottom - 1)) && box.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth && c.scrollWidth <= c.clientWidth + 1, below: b.top >= c.getBoundingClientRect().bottom - 1, bh: Math.round(b.height), bw: Math.round(b.width), boxw: Math.round(box.width) }; })()`;
    let L = await ev(lay);
    // con `powershell -c "…"` ya no cabe en una línea: la columna del texto mide 545 px como mucho
    check(L.ok && L.lines <= 2 && !L.below, 'escritorio: el comando se ve entero en 2 líneas como mucho, con «Copiar» al lado', JSON.stringify(L));
    await ev(`(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.__clip = x; } } }); })()`);   // no se toca el portapapeles de verdad
    for (const [l, [k, nav, alt]] of Object.entries(K)) {
      await ev(`(() => { const s = document.getElementById('lang'); s.value = '${l}'; s.dispatchEvent(new Event('change')); })()`); await sleep(100);
      const v = await ev(`(() => ({ k: document.querySelector('.cmd-k').textContent, nav: document.querySelector('a.top-dl').textContent, alt: document.querySelector('a.dl-alt').textContent, how: document.querySelector('.cmd-how').textContent, see: document.querySelector('a.see-script').textContent, gh: document.querySelector('.cta a.gh:not(.dl-alt)').textContent.trim(), sf: document.querySelector('[data-i="sfCmd"]').textContent, cmd: document.getElementById('install-cmd').textContent }))()`);
      check(v.k.startsWith(k) && v.nav === nav && v.alt.includes(alt) && !/Windows|bit/i.test(v.alt) && v.how.includes('Terminal') && !/admin|powershell/i.test(v.how + v.k) && v.how.length <= 90 && v.gh === 'GitHub' && v.see.length > 5 && v.sf.includes('GitHub') && v.cmd === CMD, `comando en ${l}`, JSON.stringify(v).slice(0, 260));
    }
    await ev(`(() => { const s = document.getElementById('lang'); s.value = 'es'; s.dispatchEvent(new Event('change')); })()`); await sleep(100);
    await ev(`window.__clip = ''; document.querySelector('.cmd-cp').click()`); await sleep(300);
    const cp = await ev(`[window.__clip, document.querySelector('.cmd-cp').textContent, document.querySelector('.cmd-cp').classList.contains('ok')]`);
    check(cp[0] === CMD && cp[1] === 'Copiado' && cp[2], '«Copiar» pone el comando entero en el portapapeles y lo dice', JSON.stringify(cp));
    await sleep(2400);
    check(await ev(`document.querySelector('.cmd-cp').textContent`) === 'Copiar', 'a los 2 segundos el botón vuelve a decir «Copiar»');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(400);
    L = await ev(lay);
    check(L.ok && L.lines <= 3 && L.below && L.bh >= 44 && L.bw === L.boxw - 2, 'móvil (390 px): el comando se ve entero en 3 líneas como mucho (cortado por los espacios) y «Copiar» va debajo, a todo el ancho', JSON.stringify(L));
    await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    L = await ev(lay);
    check(L.ok && L.below, 'móvil estrecho (360 px): el comando se ve entero, sin desbordar la página', JSON.stringify(L));
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    await ev(`document.getElementById('instalar').scrollIntoView({ block: 'center' })`); await sleep(300);
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'comando-movil.png'), Buffer.from(r.data, 'base64')));
    await cdp('Emulation.clearDeviceMetricsOverride'); await ev(`scrollTo(0, 0)`); await sleep(400);
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'comando.png'), Buffer.from(r.data, 'base64')));
    // --- el .exe, la otra forma
    for (const [l, [h, a, b]] of Object.entries(WANT)) {
      await ev(`(() => { const s = document.getElementById('lang'); s.value = '${l}'; s.dispatchEvent(new Event('change')); })()`); await sleep(100);
      await ev(`document.querySelector('a.dl-alt').click()`); await sleep(400);
      const t = await ev(`(() => { const b = document.getElementById('dl-toast'); return { on: b.classList.contains('on'), op: getComputedStyle(b).opacity, text: b.innerText, x: b.querySelector('.dl-x').getAttribute('aria-label'), role: b.getAttribute('role') }; })()`);
      check(t.on && Number(t.op) > 0.9 && t.text.includes(h) && t.text.includes(a) && t.text.includes(b) && t.role === 'status' && t.x, `aviso en ${l}`, JSON.stringify(t).slice(0, 220));
    }
    await cdp('Page.captureScreenshot', { format: 'png' }).then((r) => fs.writeFileSync(path.join(outDir, 'aviso.png'), Buffer.from(r.data, 'base64')));
    check(await ev(`document.querySelectorAll('#dl-toast').length === 1`), 'pulsar varias veces no apila avisos');
    await ev(`document.querySelector('#dl-toast .dl-x').click()`); await sleep(400);
    check(await ev(`!document.getElementById('dl-toast').classList.contains('on')`), 'la × lo cierra');
    await ev(`document.querySelector('a.dl-alt').click()`); await sleep(9600);
    check(await ev(`!document.getElementById('dl-toast').classList.contains('on')`), 'se va solo a los 9 s');
  } catch (e) { check(false, 'excepción', e.message); }
  finally { try { ws.close(); } catch { } ch.kill(); srv.close(); }
  fs.writeFileSync(path.join(outDir, 'resultado.txt'), results.join('\n'));
  console.log(results.join('\n')); console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
