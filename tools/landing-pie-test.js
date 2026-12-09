// Uso: node tools/landing-pie-test.js <chrome.exe> <landing> <carpeta de salida>
// Prueba del pie de las tres páginas (portada, privacidad y aviso legal): cuatro bloques (marca y tres listas),
// cada enlace lleva a algo que existe, los cinco idiomas tienen todos los textos y en móvil se apila sin salirse.
// Todo contra los archivos de landing/, sin red.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, landing, outDir] = process.argv;
const PORT = 9381;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
const errors = [];
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };

const IDIOMAS = ['es', 'en', 'pt', 'fr', 'de'];
const fileUrl = (f) => 'file:///' + path.resolve(landing, f).split(path.sep).join('/');
const url = fileUrl('index.html');
// en las páginas internas las anclas viven en la portada, así que se comprueban contra index.html
const indexHtml = fs.readFileSync(path.resolve(landing, 'index.html'), 'utf8');

(async () => {
  const prof = path.resolve(outDir, 'chrome-pie'); fs.rmSync(prof, { recursive: true, force: true });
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
    const abrir = async (lang, archivo = 'index.html') => {
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('vigia-lang', ${JSON.stringify(lang)}); } catch {}` });
      await cdp('Page.navigate', { url: fileUrl(archivo) });
      for (let i = 0; i < 100; i++) { await sleep(80); try { if (await ev(`document.readyState === 'complete' && !!document.querySelector('footer .ft-col')`)) break; } catch { /* navegando */ } }
      await sleep(250);
    };

    // ---------- forma del pie ----------
    await abrir('es');
    check(await ev(`document.querySelectorAll('footer .ft-col').length === 3`), 'el pie tiene tres listas de enlaces', String(await ev(`document.querySelectorAll('footer .ft-col').length`)));
    check(await ev(`!!document.querySelector('footer .ft-brand .brand') && !!document.querySelector('footer .ft-brand svg.do')`), 'el bloque de la marca lleva el logo y la bandera');
    const titulos = await ev(`[...document.querySelectorAll('footer .ft-col h3')].map((h) => h.textContent)`);
    check(titulos.length === 3 && titulos.every((t) => t.trim().length > 2), 'cada lista tiene su título', titulos.join(' · '));
    const porCol = await ev(`[...document.querySelectorAll('footer .ft-col')].map((c) => c.querySelectorAll('a').length)`);
    check(porCol.every((n) => n === 4), 'cada lista tiene cuatro enlaces', porCol.join(','));

    // ---------- los enlaces llevan a algo que existe ----------
    const enlaces = await ev(`[...document.querySelectorAll('footer a')].map((a) => ({ txt: a.textContent.trim(), href: a.getAttribute('href') }))`);
    check(enlaces.length === 13, 'trece enlaces en el pie (licencia y las tres listas)', String(enlaces.length));
    check(enlaces.every((l) => l.href && l.href !== '#' && l.href.trim().length > 1), 'ningún enlace vacío', JSON.stringify(enlaces.filter((l) => !l.href || l.href === '#')));
    check(enlaces.every((l) => l.txt.length > 0), 'ningún enlace sin texto');
    const anclas = enlaces.filter((l) => l.href.startsWith('#')).map((l) => l.href.slice(1));
    const faltan = [];
    for (const a of anclas) if (!(await ev(`!!document.getElementById(${JSON.stringify(a)})`))) faltan.push(a);
    check(faltan.length === 0, 'cada enlace de la propia página apunta a una parte que existe', faltan.join(','));
    const paginas = enlaces.filter((l) => l.href.endsWith('.html')).map((l) => l.href);
    const sinArchivo = paginas.filter((p) => !fs.existsSync(path.resolve(landing, p)));
    check(sinArchivo.length === 0, 'las páginas del pie están en landing/', sinArchivo.join(','));
    const fuera = enlaces.filter((l) => l.href.startsWith('http'));
    check(fuera.every((l) => l.href.startsWith('https://')), 'lo que sale fuera va por https', fuera.map((l) => l.href).filter((h) => !h.startsWith('https://')).join(','));
    check(fuera.some((l) => l.href === 'https://github.com/JcperezDev/vigia') && fuera.some((l) => l.href.endsWith('/releases/latest'))
      && fuera.some((l) => l.href.includes('labels=bug')) && fuera.some((l) => l.href.includes('labels=idea')) && fuera.some((l) => l.href.includes('paypal.com')),
      'están GitHub, la última versión, los dos de avisos y el de apoyar');
    check(!fuera.some((l) => l.href.endsWith('/Vigia-Setup.exe')), 'el pie no añade otra descarga directa del .exe: el comando sigue siendo la puerta principal');

    // ---------- cabe y no se sale ----------
    const ancho = await ev(`(() => { const f = document.querySelector('footer'); return { f: Math.round(f.getBoundingClientRect().width), doc: document.documentElement.clientWidth, cols: getComputedStyle(f).gridTemplateColumns.split(' ').length }; })()`);
    check(ancho.f <= ancho.doc + 1, 'el pie no se sale de la ventana', JSON.stringify(ancho));
    check(ancho.cols === 4, 'en escritorio son cuatro columnas', String(ancho.cols));
    const solapa = await ev(`(() => { const c = [...document.querySelectorAll('footer .ft-col, footer .ft-brand')].map((e) => e.getBoundingClientRect()); for (let i = 1; i < c.length; i++) if (c[i].left < c[i - 1].right - 1 && Math.abs(c[i].top - c[i - 1].top) < 5) return true; return false; })()`);
    check(!solapa, 'las columnas no se pisan entre ellas');

    // ---------- los cinco idiomas, completos ----------
    for (const lang of IDIOMAS) {
      await abrir(lang);
      const t = await ev(`(() => { const f = document.querySelector('footer'); return { txt: f.innerText.replace(/\\s+/g, ' ').trim(), claves: [...f.querySelectorAll('[data-i], [data-f]')].map((e) => ({ k: (e.dataset.i || e.dataset.f), v: e.textContent.trim() })) }; })()`);
      const puesto = await ev(`document.documentElement.lang`);
      check(puesto === lang, `${lang}: la página se pone en ese idioma`, puesto);
      const vacias = t.claves.filter((c) => c.v.length === 0).map((c) => c.k);
      check(vacias.length === 0, `${lang}: ningún texto del pie se queda vacío`, vacias.join(','));
      check(t.txt.length > 120, `${lang}: el pie tiene texto`, String(t.txt.length));
      const lic = (t.claves.find((c) => c.k === 'fLic') || { v: '' }).v;
      check(lic.includes('GPL-3.0') && !/comercial|commercial|kommerz/i.test(t.txt), `${lang}: el pie nombra la licencia GPL-3.0 y ya no la no comercial`, lic);
      if (lang !== 'es') {
        // texto que solo debería verse en español; en portugués «Aviso legal» se escribe igual, así que no cuenta
        const esp = ['Todas las versiones', 'Licencia GPL-3.0', 'Privacidad', 'Aviso legal', 'Copias de seguridad', 'Apoyar el proyecto', 'Qué cambia en tu PC', 'Última versión'];
        const salvo = { pt: ['Aviso legal'] }[lang] || [];
        const quedan = esp.filter((e) => !salvo.includes(e) && new RegExp(`(^|[^\\p{L}])${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(t.txt));
        check(quedan.length === 0, `${lang}: no queda texto en español sin traducir`, quedan.join(' | '));
      }
    }

    // ---------- el mismo pie en privacidad y aviso legal ----------
    for (const pagina of ['privacidad.html', 'legal.html']) {
      await abrir('es', pagina);
      check(await ev(`document.querySelectorAll('footer .ft-col').length === 3 && !!document.querySelector('footer .ft-brand svg.do')`), `${pagina}: lleva el mismo pie de cuatro bloques`);
      const ls = await ev(`[...document.querySelectorAll('footer a')].map((a) => a.getAttribute('href'))`);
      check(ls.length === 13, `${pagina}: trece enlaces en el pie`, String(ls.length));
      const rotos = ls.filter((h) => h.endsWith('.html') && !fs.existsSync(path.resolve(landing, h)));
      check(rotos.length === 0, `${pagina}: las páginas del pie existen`, rotos.join(','));
      const dentro = ls.filter((h) => h.startsWith('index.html#')).map((h) => h.split('#')[1]);
      const sinAncla = dentro.filter((a) => !indexHtml.includes(`id="${a}"`));
      check(dentro.length >= 3 && sinAncla.length === 0, `${pagina}: los enlaces a la portada apuntan a partes que existen`, sinAncla.join(','));
      check(!ls.some((h) => h.endsWith('/Vigia-Setup.exe')), `${pagina}: tampoco añade descarga directa del .exe`);
      const forma = await ev(`(() => { const f = document.querySelector('footer'); const cs = getComputedStyle(f); return { cols: cs.gridTemplateColumns.split(' ').length, grid: cs.display, cabe: f.getBoundingClientRect().right <= document.documentElement.clientWidth + 1 }; })()`);
      check(forma.grid === 'grid' && forma.cols === 4 && forma.cabe, `${pagina}: cuatro columnas y dentro de la ventana`, JSON.stringify(forma));
      await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }).then((r) => fs.writeFileSync(path.join(outDir, `pie-${pagina.replace('.html', '')}.png`), Buffer.from(r.data, 'base64')));
      for (const lang of IDIOMAS) {
        await abrir(lang, pagina);
        const puesto = await ev(`document.documentElement.lang`);
        const vacias = await ev(`[...document.querySelectorAll('footer [data-f]')].filter((e) => !e.textContent.trim()).map((e) => e.dataset.f)`);
        const txt = await ev(`document.querySelector('footer').innerText.replace(/\\s+/g, ' ').trim()`);
        const esp = lang === 'es' ? [] : ['Todas las versiones', 'Licencia GPL-3.0', 'Copias de seguridad', 'Apoyar el proyecto', 'Qué cambia en tu PC', 'Última versión'].filter((e) => txt.includes(e));
        check(puesto === lang && vacias.length === 0 && esp.length === 0, `${pagina} · ${lang}: pie traducido y completo`, `${puesto} ${vacias.join(',')} ${esp.join('|')}`.trim());
        check(txt.includes('GPL-3.0') && !/comercial|commercial|kommerz/i.test(txt), `${pagina} · ${lang}: el pie nombra la licencia GPL-3.0`, txt.slice(0, 160));
      }
    }

    // ---------- móvil ----------
    await abrir('es');
    await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(300);
    const movil = await ev(`(() => { const f = document.querySelector('footer'); const r = f.getBoundingClientRect(); const cols = getComputedStyle(f).gridTemplateColumns.split(' ').length; const ancho = [...f.querySelectorAll('a, p, h3')].every((e) => e.getBoundingClientRect().right <= document.documentElement.clientWidth + 1); return { cols, cabe: r.width <= document.documentElement.clientWidth + 1 && ancho, alto: Math.round(r.height) }; })()`);
    check(movil.cols <= 2, 'en móvil el pie se apila en dos columnas o menos', String(movil.cols));
    check(movil.cabe, 'en móvil nada se sale del borde', JSON.stringify(movil));
    await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }).then((r) => fs.writeFileSync(path.join(outDir, 'pie-movil.png'), Buffer.from(r.data, 'base64')));
    await cdp('Emulation.clearDeviceMetricsOverride');
    await sleep(200);
    await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }).then((r) => fs.writeFileSync(path.join(outDir, 'pie-escritorio.png'), Buffer.from(r.data, 'base64')));

    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | ').slice(0, 300));
  } catch (e) {
    check(false, 'la prueba terminó sola: ' + e.message);
  } finally {
    try { ws && ws.close(); } catch { /* ya */ }
    ch.kill();
    fs.mkdirSync(outDir, { recursive: true });
    const out = results.join('\n') + (errors.length ? `\n\nerrores de JavaScript:\n${errors.join('\n')}` : '') + `\n\n${results.length - fails} OK, ${fails} FAIL\n`;
    fs.writeFileSync(path.join(outDir, 'landing-pie.txt'), out);
    process.stdout.write(out);
    process.exit(fails ? 1 : 0);
  }
})();
