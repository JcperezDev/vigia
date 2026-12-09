// Uso: node tools/landing-safe-test.js <chrome.exe> <landing> <carpeta de salida>
// Prueba en Chrome headless de la sección «Si Windows te avisa»: textos en los 5 idiomas con los botones de Windows de ese idioma,
// huella y botón Copiar, enlace a VirusTotal, y que el «0/71» se esconda si GitHub publica otro instalador. Sin red: GitHub se simula.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const [, , chrome, site, outDir] = process.argv;
const PORT = 9367, WEB = 9368;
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
const H = '8df877c8039580ed8f2f91d456bf4e0ffe0d8e884988d874e3522e0f855e8f8e';
const WANT = { es: ['Más información', 'Ejecutar de todas formas', 'Editor desconocido'], en: ['More info', 'Run anyway', 'Unknown publisher'], pt: ['Mais informações', 'Executar assim mesmo', 'Editor desconhecido'], fr: ['Informations complémentaires', 'Exécuter quand même', 'Éditeur inconnu'], de: ['Weitere Informationen', 'Trotzdem ausführen', 'Unbekannter Herausgeber'] };
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise((r) => srv.listen(WEB, '127.0.0.1', r));
  const prof = path.resolve(outDir, 'chrome-prof'); fs.rmSync(prof, { recursive: true, force: true });
  const ch = spawn(chrome, ['--headless=new', '--noerrdialogs', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try {
    let tgt;
    for (let i = 0; i < 150 && !tgt; i++) { await sleep(200); try { tgt = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page'); } catch { /* arrancando */ } }
    ws = new WebSocket(tgt.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });   // el portapapeles exige página con foco, como en un navegador normal
    await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: `http://127.0.0.1:${WEB}` }).catch(() => {});
    // GitHub simulado: primero con el mismo instalador analizado, luego con uno nuevo
    let digest = H;
    await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://api.github.com/*' }] });
    ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.method === 'Fetch.requestPaused') {
      const body = JSON.stringify({ tag_name: 'v0.21.5', assets: [{ name: 'Vigia-Setup.exe', digest: 'sha256:' + digest }] });
      cdp('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(body).toString('base64') }); } });
    const shot = async (name, sel) => {
      const r = await ev(`(() => { const b = document.querySelector('${sel}').getBoundingClientRect(); return { x: 0, y: b.top + scrollY - 20, w: innerWidth, h: b.height + 40 }; })()`);
      const s = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
      fs.writeFileSync(path.join(outDir, name), Buffer.from(s.data, 'base64'));
    };
    await cdp('Page.navigate', { url: `http://127.0.0.1:${WEB}/` }); await sleep(1800);
    await shot('portada.png', '.pitch');
    check(await ev(`!!document.getElementById('seguro')`), 'la sección existe');
    check(await ev(`!document.querySelector('#seguro img')`), 'sin capturas de pantalla: el aviso es HTML');
    check(await ev(`(() => { const d = document.getElementById('ss-pasos'); return !!d && !d.open && !document.querySelector('.ss-steps').checkVisibility() && document.querySelector('.ss-sum').checkVisibility(); })()`), 'los dos pasos azules salen plegados, con su botón a la vista');
    await ev(`document.getElementById('seguro').scrollIntoView()`); await sleep(300); await shot('seguro-plegado.png', '#seguro');
    await ev(`document.querySelector('#ss-pasos summary').click()`); await sleep(400);
    check(await ev(`document.getElementById('ss-pasos').open && document.querySelector('.ss-steps').checkVisibility() && document.querySelector('.ss-steps').getBoundingClientRect().height > 100`), 'un clic en el botón los despliega');
    for (const [l, words] of Object.entries(WANT)) {
      await ev(`(() => { const s = document.getElementById('lang'); s.value = '${l}'; s.dispatchEvent(new Event('change')); })()`); await sleep(150);
      const txt = await ev(`document.getElementById('seguro').innerText`);
      const miss = words.filter((w) => !txt.includes(w));
      check(!miss.length && txt.includes('Vigia-Setup.exe') && txt.includes('71'), `textos en ${l}`, miss.join(', '));
      const empty = await ev(`[...document.querySelectorAll('#seguro [data-i], .trust [data-i], nav [data-i]')].filter((e) => !e.textContent.trim()).map((e) => e.dataset.i)`);
      check(!empty.length, `sin textos vacíos en ${l}`, empty.join(','));
      if (l === 'es' || l === 'en') { await ev(`document.getElementById('seguro').scrollIntoView()`); await sleep(300); await shot(`seguro-${l}.png`, '#seguro'); }
    }
    await ev(`(() => { const s = document.getElementById('lang'); s.value = 'es'; s.dispatchEvent(new Event('change')); })()`); await sleep(150);
    check(await ev(`document.getElementById('setup-hash').textContent`) === H, 'huella escrita = la publicada');
    check(await ev(`(() => { const c = document.getElementById('hash-cmd'), b = c.nextElementSibling.getBoundingClientRect(); return [...c.children].every((e) => [...e.getClientRects()].every((r) => r.right <= b.left + 1)); })()`), 'escritorio: el comando no pisa el botón Copiar');
    check(await ev(`document.getElementById('vt-link').href`) === `https://www.virustotal.com/gui/file/${H}`, 'enlace a VirusTotal de ese archivo');
    check(await ev(`document.querySelector('.pf-big').getClientRects().length > 0`), '0/71 visible con el instalador analizado');
    const dbg = await ev(`(() => { const r = { has: !!navigator.clipboard }; try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.__clip = x; } } }); r.def = true; } catch (e) { r.err = String(e); } return r; })()`);   // Chrome headless no da portapapeles: se comprueba lo que la web le pasa
    await ev(`document.querySelector('.cp[data-copy="setup-hash"]').click()`); await sleep(300);
    const btn = await ev(`document.querySelector('.cp[data-copy="setup-hash"]').textContent`);
    const clip = await ev(`window.__clip || ''`);
    check(btn === 'Copiada' && clip.trim() === H, 'Copiar pone la huella en el portapapeles', `${btn} / ${clip.slice(0, 12)} / ${JSON.stringify(dbg)}`);
    await sleep(2500);
    check(await ev(`document.querySelector('.cp[data-copy="setup-hash"]').textContent`) === 'Copiar', 'el botón vuelve a «Copiar»');
    check(await ev(`document.querySelector('a[href="#seguro"][data-i="navSafe"]') !== null`), 'enlace «Seguridad» en el menú');
    // el código es privado: la nota no enlaza a él y la web no manda a clonar ni a leer el código
    check(await ev(`(() => { const p = document.querySelector('[data-i="pfVtB"]'); return !!p && !p.querySelector('a') && /PowerShell/.test(p.textContent); })()`), 'la nota del instalador no enlaza al código');
    check(await ev(`!/git clone|\\/app\\/(Puente|Vigia)\\//.test(document.body.innerHTML) && !document.querySelector('#code, pre.term, a[href="#code"]') && !/Sin sorpresas|No surprises/.test(document.body.textContent)`), 'sin enlaces al código y sin la sección «Sin sorpresas»');
    // aviso al descargar con enlace a la sección
    await ev(`document.querySelectorAll('a[href$="/Vigia-Setup.exe"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()))`);
    await ev(`document.querySelector('a.dl-alt').click()`); await sleep(300);
    check(await ev(`(() => { const a = document.querySelector('#dl-toast .dl-more'); return !!a && a.getAttribute('href') === '#seguro' && a.textContent.length > 5; })()`), 'el aviso de descarga enlaza a la sección');
    await ev(`document.getElementById('ss-pasos').open = false`);
    await ev(`document.querySelector('#dl-toast .dl-more').click()`); await sleep(300);
    check(await ev(`document.getElementById('ss-pasos').open`), 'el enlace del aviso de descarga abre los pasos');
    // instalador nuevo: el 0/71 ya no vale
    digest = 'ab'.repeat(32);
    await cdp('Page.reload'); await sleep(1800);
    const st = await ev(`({ stale: document.documentElement.classList.contains('vt-stale'), hash: document.getElementById('setup-hash').textContent, spans: document.querySelectorAll('#setup-hash span').length, vt: document.getElementById('vt-link').href, big: document.querySelector('.pf-big').getClientRects().length, trust: getComputedStyle(document.querySelector('.trust li.vt-fresh')).display, note: document.querySelector('.pf-note').getClientRects().length, nw: getComputedStyle(document.querySelector('.vt-new')).display })`);
    check(st.stale && st.spans === 2 && st.hash === digest && st.vt.endsWith(digest) && st.big === 0 && st.note === 0 && st.trust === 'none' && st.nw !== 'none', 'instalador nuevo: cambia huella y enlace, esconde el 0/71', JSON.stringify({ ...st, hash: st.hash.slice(0, 6), vt: st.vt.slice(-6) }));
    await ev(`document.getElementById('seguro').scrollIntoView()`); await sleep(300); await shot('seguro-nuevo.png', '.proof');
    // móvil
    digest = H;
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cdp('Page.reload'); await sleep(1800);
    const ov = await ev(`(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('#seguro *')].filter((e) => e.getBoundingClientRect().right > w + 1).map((e) => e.className || e.tagName).slice(0, 5); })()`);
    check(!ov.length, 'móvil: nada se sale por la derecha', ov.join(','));
    check(await ev(`(() => { const c = document.getElementById('hash-cmd'), b = c.nextElementSibling.getBoundingClientRect(); return [...c.children].every((e) => [...e.getClientRects()].every((r) => r.right <= b.left + 1)); })()`), 'móvil: el comando no pisa el botón Copiar');
    await ev(`document.getElementById('seguro').scrollIntoView()`); await sleep(300); await shot('seguro-movil.png', '#seguro');
  } catch (e) { check(false, 'excepción', e.message); }
  finally { try { ws.close(); } catch { } ch.kill(); srv.close(); }
  fs.writeFileSync(path.join(outDir, 'resultado.txt'), results.join('\n'));
  console.log(results.join('\n')); console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
