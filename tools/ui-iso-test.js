// Uso: node tools/ui-iso-test.js <chrome.exe> <app/Vigia/wwwroot> <carpeta de salida>
// Prueba en Chrome headless (sin ventana), con un WebView simulado, de la sección ISO: tres tarjetas arriba
// (oficial, sin relleno, USB), qué botón manda qué y cómo cambian al elegir una ISO. No toca Windows.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [, , chrome, wwwroot, outDir] = process.argv;
const PORT = 9357;

let id = 0; const pending = new Map(); let ws;
const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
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
        try { localStorage.setItem('vigia-lang', 'es'); } catch {}
        window.chrome = window.chrome || {};
        window.chrome.webview = { postMessage: (m) => window.__sent.push(m), addEventListener: (t, f) => { if (t === 'message') ls.push(f); }, removeEventListener() {} };
        window.__emit = (type, payload) => ls.forEach((f) => f({ data: { type, payload } }));
      })();` });
    const url = 'file:///' + path.resolve(wwwroot, 'index.html').replace(/\\/g, '/');
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
    const txt = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ''`);
    await cdp('Page.navigate', { url }); await loaded(url);
    await ev(`try { localStorage.setItem('vigia-tour', 'done'); } catch {}`);
    await emit('settings', { cfg: { updateCheck: true, intro: false, memAuto: false, memAutoThreshold: 85, memAutoIntervalMin: 5, protect: [], terms: 'gpl-3.0' }, lab: false, autoStart: false, protectZones: [], protectDefault: [], termsVersion: 'gpl-3.0' });
    await sleep(300);
    await ev(`(() => { const b = document.getElementById('tour-skip'); if (b && b.getClientRects().length) b.click(); })()`); await sleep(200);
    await ev(`document.querySelector('.nav[data-view="iso"]').click()`); await sleep(300); await sent();
    check(await visible('#view-iso'), 'la sección ISO se abre');
    check(await ev(`document.querySelectorAll('#view-iso .iso-cards > .iso-card').length`) === 3, 'arriba hay tres tarjetas');
    const titles = await ev(`[...document.querySelectorAll('.iso-card h2')].map((h) => h.textContent).join(' | ')`);
    check(titles === 'Windows 11 oficial | Windows 11 sin relleno | Pasar a un USB', 'títulos de las tarjetas', titles);
    check(await ev(`[...document.querySelectorAll('.iso-card')].every((c) => c.querySelectorAll('.iso-tags li').length === 3 && !!c.querySelector('.iso-art svg, .iso-art img.iso-logo'))`), 'cada tarjeta trae dibujo y tres datos');
    const chipTops = await ev(`[...document.querySelectorAll('.iso-tags')].map((u) => Math.round(u.getBoundingClientRect().top))`);
    check(new Set(chipTops).size === 1, 'los datos de las tres tarjetas empiezan a la misma altura', JSON.stringify(chipTops));
    const tops = await ev(`[...document.querySelectorAll('.iso-card')].map((c) => Math.round(c.getBoundingClientRect().top))`);
    check(new Set(tops).size === 1, 'a 1400 px las tres van en una fila', JSON.stringify(tops));
    const btnTops = await ev(`[...document.querySelectorAll('.iso-card .iso-go')].map((c) => Math.round(c.getBoundingClientRect().bottom))`);
    check(new Set(btnTops).size === 1, 'los botones quedan alineados abajo', JSON.stringify(btnTops));
    check(await ev(`!document.getElementById('iso-lite-go').disabled && !document.getElementById('iso-lite-hint').hidden`), 'sin ISO «Elegir qué cambia» se puede pulsar y dice que baja la oficial primero');
    await sent(); await ev(`document.getElementById('iso-lite-go').click()`); await sleep(80);
    { const s = await sent(); check(s.length === 1 && s[0].cmd === 'isoGetWindows' && s[0].ver === '11', 'sin ISO, «Elegir qué cambia» baja la oficial de Microsoft', JSON.stringify(s)); }
    check(!/Rufus|Ventoy/i.test(await txt('#view-iso')), 'no nombra programas de otros');
    check(await ev(`document.querySelector('#iso-ver [data-ver="11"]').getAttribute('aria-checked') === 'true'`), 'Windows 11 viene elegido');
    const logos = async () => ev(`[...document.querySelectorAll('#view-iso .iso-card')].map((c) => { const i = c.querySelector('img.iso-logo'); return i ? i.getAttribute('src') + ':' + (i.complete && i.naturalWidth > 0) + ':' + Math.round(i.getBoundingClientRect().width) : 'sin logo'; }).join(' | ')`);
    check((await logos()) === 'marcas/windows-11.svg:true:48 | marcas/windows-11.svg:true:48 | sin logo', 'Windows 11: las dos tarjetas de Windows llevan su logo (cargado, 48 px); la del USB no', await logos());
    check(await ev(`document.getElementById('iso-local').checked && !document.getElementById('iso-user-row').hidden`), '«Cuenta local» viene marcada y con su casilla de nombre');
    check(await ev(`['iso', 'usb'].every(p => { const l = document.querySelector('label[for="' + p + '-user"]'); return !!l && l.textContent === 'Nombre de la cuenta' && l.nextElementSibling.id === p + '-user'; })`), 'el nombre de la cuenta tiene su etiqueta, justo encima de la casilla (ISO y USB)', await ev(`['iso', 'usb'].map(p => { const l = document.querySelector('label[for="' + p + '-user"]'); return l ? l.textContent + '>' + (l.nextElementSibling || {}).id : 'sin etiqueta'; }).join(' | ')`));
    check(await ev(`['iso-user', 'usb-user'].every(id => { const i = document.getElementById(id); return i.value === '' && !i.hasAttribute('value') && i.placeholder === 'Tu nombre'; })`), 'el nombre de la cuenta local viene vacío, con «Tu nombre» de pista (ISO y USB)', await ev(`['iso-user', 'usb-user'].map(id => JSON.stringify(document.getElementById(id).value)).join(' ')`));
    check(/te lo pide/.test(await txt('#iso-user-hint')), 'vacío: la ayuda dice que Windows lo pide al instalar', await txt('#iso-user-hint'));
    await ev(`document.querySelector('#iso-ver [data-ver="10"]').click()`); await sleep(150);
    const t10 = await ev(`[...document.querySelectorAll('.iso-card h2')].map((h) => h.textContent).join(' | ')`);
    check(t10.startsWith('Windows 10 oficial | Windows 10 sin relleno'), 'con Windows 10 los títulos cambian', t10);
    await sleep(150);
    check((await logos()) === 'marcas/windows-10.svg:true:48 | marcas/windows-10.svg:true:48 | sin logo', 'con Windows 10 el logo cambia al de Windows 10', await logos());
    check(await ev(`!document.getElementById('iso-w10') && !/ya no recibe parches/.test(document.getElementById('view-iso').textContent)`), 'con Windows 10 no se repite debajo lo que ya dice la tarjeta');
    check(await ev(`document.getElementById('iso-skip-row').hidden && !document.getElementById('iso-skip').checked`), 'con Windows 10 no se ofrece saltar requisitos (no los pide)');
    check((await txt('#iso-tag-req')) === 'Sin soporte de Microsoft', 'el dato de requisitos dice que no tiene soporte', await txt('#iso-tag-req'));
    fs.writeFileSync(path.join(outDir, 'iso-win10.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.getElementById('iso-ms').click()`); await sleep(100);
    const s10 = await sent();
    check(s10.some((m) => m.cmd === 'isoGetWindows' && m.ver === '10'), 'con Windows 10 «Bajar de Microsoft» pide la 10', JSON.stringify(s10));
    await emit('isoDl', { state: 'start', ver: '10', path: 'C:\\Users\\x\\Downloads' }); await sleep(80);
    await emit('isoDl', { state: 'progress', pct: 12, received: 1e9, total: 6e9 }); await sleep(80);
    check((await txt('#iso-dl-step')) === 'Bajando Windows 10 de Microsoft · 12 %', 'la barra dice qué Windows baja', await txt('#iso-dl-step'));
    await emit('isoDl', { state: 'done' }); await sleep(80);
    await ev(`document.querySelector('#iso-ver [data-ver="11"]').click()`); await sleep(150);
    check(await ev(`!document.getElementById('iso-skip-row').hidden && document.getElementById('iso-tag-req').textContent === 'Pide TPM 2.0'`), 'de vuelta a Windows 11 vuelve la opción de requisitos');
    const usbR = await ev(`[...document.querySelectorAll('#iso-usb .usb-step .btn')].map((b) => Math.round(b.getBoundingClientRect().right))`);
    check(usbR.length === 4 && new Set(usbR).size === 1, 'los cuatro botones del USB quedan alineados a la derecha', JSON.stringify(usbR));
    check((await txt('#iso-usb h2')) === 'Preparar el USB', 'el panel no repite el título de la tarjeta', await txt('#iso-usb h2'));
    fs.writeFileSync(path.join(outDir, 'iso-tarjetas.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await ev(`document.getElementById('iso-ms').click()`); await sleep(100);
    let s = await sent();
    check(s.some((m) => m.cmd === 'isoGetWindows'), '«Bajar de Microsoft» pide la descarga', JSON.stringify(s));
    await ev(`document.getElementById('iso-pick').click()`); await sleep(100);
    s = await sent();
    check(s.some((m) => m.cmd === 'isoPick'), '«Ya la tengo» abre el selector', JSON.stringify(s));
    await ev(`document.getElementById('iso-lite-go').click()`); await sleep(50); await sent();
    await ev(`document.getElementById('iso-dl').scrollIntoView()`); await sleep(100);
    await emit('isoSource', { path: 'D:\\ISO\\Win11_25H2_Spanish_x64.iso', bytes: 7.6e9, editions: [{ index: 1, name: 'Windows 11 Home' }, { index: 6, name: 'Windows 11 Pro' }] });
    await sleep(1200);
    { const top = await ev(`Math.round(document.getElementById('iso-opts').getBoundingClientRect().top) | 0`);
      check(top >= -5 && top < 120, 'al llegar la ISO que se pidió con «Elegir qué cambia», se va sola a las opciones', String(top)); }
    await sleep(250); await sent();
    check((await txt('#iso-src')).includes('Win11_25H2_Spanish_x64.iso'), 'la tarjeta oficial muestra la ISO elegida', await txt('#iso-src'));
    check(await ev(`!document.getElementById('iso-lite-go').disabled && document.getElementById('iso-lite-hint').hidden`), 'con ISO, «Elegir qué cambia» se activa');
    await ev(`document.getElementById('iso-lite-go').click()`); await sleep(700);
    check(await ev(`Math.abs(document.getElementById('iso-opts').getBoundingClientRect().top) < 120`), '«Elegir qué cambia» lleva a las opciones');
    await ev(`document.getElementById('iso-usb-go').click()`); await sleep(700);
    check(await ev(`(() => { const r = document.getElementById('iso-usb').getBoundingClientRect(); const m = document.querySelector('main'); return r.top >= 0 && (r.top < 120 || m.scrollTop + m.clientHeight >= m.scrollHeight - 2); })()`), '«Preparar el USB» lleva a la parte del USB (arriba, o hasta el final si no da para más)', await ev(`Math.round(document.getElementById('iso-usb').getBoundingClientRect().top) + ' de ' + innerHeight`));
    check(!(await sent()).some((m) => /^(usbWrite|isoBuild)$/.test(m.cmd)), 'las tarjetas no escriben nada por sí solas');
    // USB: todo desde Vigia; solo hay que poner la memoria
    await emit('usbChanged', {}); await sleep(450);
    check((await sent()).filter((m) => m.cmd === 'usbList').length === 1, 'al poner o quitar una memoria, la lista se vuelve a mirar sola (una vez)');
    await ev(`document.getElementById('usb-ms').click()`); await sleep(100);
    s = await sent();
    check(s.some((m) => m.cmd === 'isoGetWindows' && m.ver === '11'), '«Bajar de Microsoft» también está en el paso del USB', JSON.stringify(s));
    await emit('usbList', [{ number: 4, name: 'SanDisk Ultra', bytes: 32e9, serial: 'ABC123', letters: ['E'] }]); await sleep(100);
    check(await ev(`!document.getElementById('usb-go').disabled && !document.getElementById('usb-legacy').checked`), 'con ISO y memoria se puede pasar; «PCs antiguos» viene apagado');
    check(await ev(`!document.getElementById('usb-skip').checked && !document.getElementById('usb-local').checked && !document.getElementById('usb-skip-row').hidden`),
      'USB de Windows 11: «sin TPM» y «cuenta local» se ofrecen y vienen apagadas');
    check(await ev(`document.getElementById('usb-user-row').hidden`), 'USB sin «cuenta local»: no se enseña el nombre');
    await ev(`document.getElementById('usb-local').click()`);
    await ev(`document.getElementById('usb-legacy').click()`);
    await ev(`document.getElementById('usb-go').click()`); await sleep(150);
    check((await txt('#ask-p')).includes('SanDisk Ultra') && (await txt('#ask-p')).includes('29.80 GB'), 'antes de borrar pregunta con el nombre y el tamaño de la memoria', await txt('#ask-p'));
    check(!(await sent()).some((m) => m.cmd === 'usbWrite'), 'sin confirmar no se borra nada');
    await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
    const uw = (await sent()).find((m) => m.cmd === 'usbWrite');
    check(!!uw && uw.number === 4 && uw.serial === 'ABC123' && uw.legacy === true, 'al confirmar va la memoria elegida y «también PCs antiguos»', JSON.stringify(uw));
    check(!!uw && uw.localAccount === true && uw.skipChecks === false, 'va solo lo marcado: cuenta local sí, saltar TPM no', JSON.stringify(uw));
    check(!!uw && uw.user === null, 'USB con cuenta local y sin escribir nombre: no va ninguno (Windows lo pide al instalar)', JSON.stringify(uw));
    check(await ev(`document.getElementById('usb-user').disabled`), 'mientras graba no se puede cambiar el nombre');
    check(await ev(`document.getElementById('usb-skip').disabled && document.getElementById('usb-local').disabled`), 'mientras graba no se pueden cambiar las opciones de Windows 11');
    check(await ev(`document.getElementById('usb-legacy').disabled`), 'mientras graba no se puede cambiar la opción');
    await emit('usbChanged', {}); await sleep(450);
    check(!(await sent()).some((m) => m.cmd === 'usbList'), 'mientras graba, poner o quitar memorias no toca la lista');
    await emit('usbDone', { ok: false, message: 'Cancelado.', letter: null, minutes: 0 }); await sleep(100); await sent();
    {
      const typeUsb = async (v) => { await ev(`(() => { const i = document.getElementById('usb-user'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); })()`); await sleep(60);
        return ev(`({ shown: !document.getElementById('usb-user-row').hidden, bad: document.getElementById('usb-user').classList.contains('bad'), hint: document.getElementById('usb-user-hint').textContent, off: document.getElementById('usb-go').disabled })`); };
      let w = await typeUsb('Administrador');
      check(w.shown && w.bad && w.off, 'USB: un nombre que Windows no acepta se marca y no deja pasar', JSON.stringify(w));
      w = await typeUsb('');
      check(!w.bad && !w.off && /te lo pide/.test(w.hint), 'USB: nombre vacío vale (Windows lo pide al instalar)', JSON.stringify(w));
      w = await typeUsb('Pepe');
      check(!w.bad && !w.off && /sin contraseña/.test(w.hint), 'USB: el usuario puede cambiar el nombre', JSON.stringify(w));
      await ev(`document.getElementById('usb-go').click()`); await sleep(150); await ev(`document.getElementById('ask-yes').click()`); await sleep(150);
      const uw2 = (await sent()).find((m) => m.cmd === 'usbWrite');
      check(!!uw2 && uw2.user === 'Pepe' && !('password' in uw2), 'USB: va el nombre que escribió el usuario y ninguna contraseña', JSON.stringify(uw2));
      await emit('usbDone', { ok: false, message: 'Cancelado.', letter: null, minutes: 0 }); await sleep(100); await sent();
    }
    await ev(`document.getElementById('usb-legacy').click()`); await ev(`document.getElementById('usb-local').click()`);
    const typeUser = async (v) => { await ev(`(() => { const i = document.getElementById('iso-user'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); })()`); await sleep(60);
      return ev(`({ bad: document.getElementById('iso-user').classList.contains('bad'), hint: document.getElementById('iso-user-hint').textContent, off: document.getElementById('iso-build').disabled })`); };
    let u = await typeUser('');
    check(!u.bad && !u.off && /te lo pide/.test(u.hint), 'nombre vacío vale: Windows lo pide al instalar', JSON.stringify(u));
    for (const bad of ['Administrador', 'ana/luis', 'pepe.', 'x'.repeat(21)]) {
      u = await typeUser(bad);
      check(u.bad && u.off, `«${bad.length > 20 ? 'x×21' : bad}» se marca y no deja crear la ISO`, u.hint);
    }
    u = await typeUser('José');
    check(!u.bad && !u.off && /sin contraseña/.test(u.hint), 'un nombre normal vale y avisa que va sin contraseña', JSON.stringify(u));
    await ev(`document.getElementById('iso-build').click()`); await sleep(100);
    const sb = (await sent()).find((m) => m.cmd === 'isoBuild');
    check(!!sb && sb.options.localAccount === true && sb.options.user === 'José' && !('password' in sb.options), 'al crear la ISO va la cuenta local con el nombre y ninguna contraseña', JSON.stringify(sb && sb.options));
    await emit('isoDone', { ok: false, cancelled: true, message: 'Cancelada' }); await sleep(80);
    await ev(`(() => { const c = document.getElementById('iso-local'); c.checked = false; c.dispatchEvent(new Event('change')); })()`); await sleep(60);
    check(await ev(`document.getElementById('iso-user-row').hidden`), 'sin «Cuenta local» se esconde el nombre');
    await ev(`(() => { const c = document.getElementById('iso-local'); c.checked = true; c.dispatchEvent(new Event('change')); })()`); await sleep(60);
    await ev(`document.querySelector('main').scrollTop = 0`); await sleep(150);
    fs.writeFileSync(path.join(outDir, 'iso-con-iso.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
    fs.writeFileSync(path.join(outDir, 'iso-900.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    check(await ev(`document.documentElement.scrollWidth <= innerWidth`), 'a 900 px no se sale de lado');
    const lefts = await ev(`[...document.querySelectorAll('.iso-card')].map((c) => Math.round(c.getBoundingClientRect().left))`);
    check(new Set(lefts).size === 1, 'a 900 px van una debajo de otra, sin tarjeta huérfana', JSON.stringify(lefts));
    check(errors.length === 0, 'sin errores de JavaScript', errors.join(' | '));
  } finally {
    try { ch.kill(); } catch { /* nada */ }
  }
  fs.writeFileSync(path.join(outDir, 'ui-iso.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
