// Uso: node tools/ui-monitor-test.js <chrome.exe> <ruta ABSOLUTA de app/Vigia/wwwroot> <carpeta de salida>
// Prueba del Monitor en Chrome headless (sin ventana) con un WebView simulado: no toca Windows ni sensores.
// Comprueba que sin lectura fiable del procesador se muestra «Temperatura de CPU no disponible», nunca 0 °C ni un
// valor inventado, en los cinco idiomas, y que una lectura real sí se ve con su unidad.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
if (!chrome || !wwwroot || !outDir || !path.isAbsolute(wwwroot)) { console.error('uso: ui-monitor-test.js <chrome.exe> <wwwroot absoluto> <salida>'); process.exit(2); }
const PORT = 9348;
const NA = { es: 'Temperatura de CPU no disponible.', en: 'CPU temperature not available.', pt: 'Temperatura da CPU indisponível.',
  fr: 'Température CPU indisponible.', de: 'CPU-Temperatur nicht verfügbar.' };

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const tele = (temp, gpuTemp = null) => ({ ts: Date.now(), elevated: false, notes: [],
  cpu: { name: 'Procesador de prueba', temp, load: 12, clockGhz: 3.1, cores: 8, threads: 16 },
  gpu: { name: 'GPU de prueba', temp: gpuTemp, load: 3, coreClockMhz: 500, vramUsedGb: 1, vramTotalGb: 8 },
  ram: { type: 'DDR5', speedMts: 5600, usedGb: 10, totalGb: 32, cl: 30, temp: null }, drives: [] });
const emit = (payload) => ev(`window.__emit('telemetry', ${JSON.stringify(payload)})`);
const card = `(() => { const t = document.getElementById('cpu-temp'); const p = t.parentElement; const u = p.querySelector('small');
  const na = document.getElementById('cpu-temp-na');
  return { text: t.textContent.trim(), unitShown: !!u && !u.hidden && getComputedStyle(u).display !== 'none',
    na: !na.hidden && getComputedStyle(na).display !== 'none', naText: na.textContent.trim(), naClass: p.classList.contains('na') }; })()`;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const prof = path.resolve(outDir, 'chrome-prof-monitor'); fs.rmSync(prof, { recursive: true, force: true });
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
    const url = 'file:///' + path.join(wwwroot, 'index.html').replace(/\\/g, '/');
    for (const lang of Object.keys(NA)) {
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
        (() => { const ls = []; window.__sent = [];
          try { localStorage.setItem('vigia-lang', ${JSON.stringify(lang)}); } catch {}
          window.chrome = window.chrome || {};
          window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
          window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
        })();` });
      await cdp('Page.navigate', { url }); await sleep(1200);

      for (const [what, v] of [['sin lectura (null)', null], ['sensor sin driver (0)', 0], ['negativo', -5], ['absurdo (200)', 200]]) {
        await emit(tele(v)); await sleep(150);
        const c = await ev(card);
        check(c.text !== '0' && !/\d/.test(c.text), `${lang}: ${what}: no muestra número`, c.text);
        check(!c.unitShown, `${lang}: ${what}: sin «°C»`);
        check(c.na && c.naText === NA[lang], `${lang}: ${what}: «${NA[lang]}»`, c.naText);
      }
      await emit(tele(54.6)); await sleep(150);
      let c = await ev(card);
      check(/^5[45]/.test(c.text) && c.unitShown && !c.na && !c.naClass, `${lang}: lectura real 54,6: se ve con °C y sin aviso`, JSON.stringify(c));
      await emit(tele(null)); await sleep(150);
      c = await ev(card);
      check(c.na && !c.unitShown, `${lang}: si la lectura se pierde vuelve el aviso`);
      // gráfica: tocar otros selectores de la app (Equipo, Windows 11/10, modo de Apps) no puede dejarla vacía
      await ev(`(() => { window.__txt = []; const f = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (s, ...r) { window.__txt.push(String(s)); return f.call(this, s, ...r); }; })()`);
      await ev(`['#hw-tabs button', '#iso-ver button', '#ap-tabs button'].forEach((q) => document.querySelectorAll(q)[1]?.click())`);
      await ev(`document.querySelector('.nav[data-view="monitor"]')?.click()`); await sleep(150);
      for (let i = 0; i < 3; i++) { await emit(tele(55 + i, 40)); await sleep(120); }
      await sleep(200);
      const g = await ev(`({ txt: window.__txt.slice(-40), win: document.querySelector('#mon-win [aria-checked="true"]')?.dataset.win })`);
      // el eje dice los segundos que llevamos medidos, no la ventana entera: con 3 muestras recién llegadas es el mínimo (-10s)
      check(g.txt.some((s) => /^-\d+s$/.test(s)) && !g.txt.some((s) => /NaN/.test(s)), `${lang}: gráfica sigue viva tras tocar otros selectores`, g.txt.filter((s) => /s$|NaN/.test(s)).slice(-3).join(' | '));
      check(g.txt.includes('-10s') && !g.txt.includes('-60s'), `${lang}: con pocos segundos medidos el eje no finge un minuto`, g.txt.filter((s) => /^-\d+s$/.test(s)).join(' | '));
      check(!g.txt.some((s) => /Temperatura de CPU no disponible|CPU temperature|Temperatura da CPU|Température du CPU|CPU-Temperatur/i.test(s)), `${lang}: con °C real la gráfica no dice «no disponible»`);
      check(g.win === '60', `${lang}: 1 min sigue marcado`, g.win);
      await ev(`document.querySelector('#mon-win [data-win="300"]').click()`); await sleep(200);
      check((await ev(`window.__txt.slice(-30)`)).some((s) => /^-\d+s$/.test(s)), `${lang}: 5 min no deja el eje en blanco`);
      await ev(`document.querySelector('#mon-win [data-win="60"]').click()`);
    }
    await ev("window.vigiaI18n.set('es')");
    // con cinco minutos de historia de verdad el eje ya marca la ventana entera (se deja para el final: mete pasado en el historial)
    await ev(`document.querySelector('#mon-win [data-win="300"]').click()`); await sleep(150);
    await emit({ ...tele(57, 41), ts: Date.now() - 300000 });
    await emit(tele(59, 41)); await sleep(250);
    check((await ev(`window.__txt.slice(-30)`)).includes('-300s'), 'con 5 min medidos el eje marca -300s', (await ev(`window.__txt.slice(-6)`)).join(' | '));
    await ev(`document.querySelector('#mon-win [data-win="60"]').click()`); await sleep(150);
    check((await ev(`window.__txt.slice(-20)`)).includes('-60s'), 'y al volver a 1 min, el eje marca -60s');
    // «Reparar» (aviso de sensores): solo si Vigia puede repararlo de verdad, y nunca se queda gris para
    // siempre: antes un clic lo dejaba muerto y parecía que la app se había colgado.
    const rep = `(() => { const b = document.querySelector('#privilege button'); return b ? { t: b.textContent.trim(), off: !!b.disabled } : null; })()`;
    await emit({ ...tele(null), sensorRepair: false }); await sleep(150);
    check(await ev(`document.getElementById('privilege').hidden`), 'sin reparación posible no se ofrece el botón «Reparar»');
    await emit({ ...tele(null), sensorRepair: true }); await sleep(150);
    check(await ev(`!document.getElementById('privilege').hidden`), 'si falta el servicio de sensores sí se ofrece «Reparar»');
    await ev(`window.__sent.length = 0; document.querySelector('#privilege button').click()`); await sleep(150);
    const pulsado = await ev(rep);
    check(!!pulsado && pulsado.off && /repar/i.test(pulsado.t), 'al pulsar, el botón avisa de que está trabajando', JSON.stringify(pulsado));
    check((await ev(`JSON.stringify(window.__sent)`)).includes('sensorRepair'), 'el clic pide la reparación a Vigia', await ev(`JSON.stringify(window.__sent).slice(0, 120)`));
    await sleep(8300);
    const soltado = await ev(rep);
    check(!!soltado && !soltado.off && soltado.t === 'Reparar', 'y se suelta solo: no queda gris para siempre', JSON.stringify(soltado));
    // el usuario prefirió el Monitor como estaba en 0.21.13: sin subtítulo, sin filas extra ni franja de discos
    await emit(tele(55, 40)); await sleep(200);
    const look = await ev(`(() => { const v = document.getElementById('view-monitor'), dl = (id) => document.querySelectorAll('#' + id + ' dl > div').length;
      return { sub: !!v.querySelector('.head .sub'), disks: !!document.getElementById('mon-disks'), extra: ['gpu-power','gpu-hotspot','gpu-fan','ram-free'].filter((id) => document.getElementById(id)),
        cpu: dl('g-cpu'), gpu: dl('g-gpu'), carga: document.querySelector('#g-cpu dt').textContent }; })()`);
    check(!look.sub && !look.disks && look.extra.length === 0 && look.cpu === 3 && look.gpu === 3 && look.carga === 'Carga', 'Monitor con el diseño de 0.21.13 (sin subtítulo, sin filas extra ni franja de discos)', JSON.stringify(look));
    check(await ev(`[...document.styleSheets].every((s) => { try { return [...s.cssRules].every((r) => !/#view-monitor \\.(gauge|band|big|model)\\b|mon-disks/.test(r.cssText)); } catch { return true; } })`),
      'sin los estilos que cambiaban las tarjetas del Monitor');
    for (const width of [1400, 1000, 720]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(200);
      check(await ev(`(() => { const v = document.getElementById('view-monitor'); return v.scrollWidth <= v.clientWidth + 1 && [...v.querySelectorAll('.gauge')].every(e => e.scrollWidth <= e.clientWidth + 1); })()`), `Monitor sin desbordamiento horizontal a ${width}px`);
    }
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(150);
    const capture = await cdp('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, 'monitor.png'), Buffer.from(capture.data, 'base64'));
    check(errors.length === 0, 'sin errores de JavaScript' , errors.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'excepción en la prueba', String(e && e.stack || e)); }
  finally { try { ws && ws.close(); } catch { } ch.kill(); }
  console.log(results.join('\n'));
  console.log(`UI monitor OK=${results.length - fails} FAIL=${fails}`);
  process.exit(fails ? 1 : 0);
})();
