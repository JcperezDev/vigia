(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const host = window.chrome && window.chrome.webview;
  const send = (msg) => host && host.postMessage(msg);

  const fmt = (v, d = 0, unit = '') => (v === null || v === undefined || Number.isNaN(v)) ? 'N/D'
    : `${Number(v).toLocaleString(window.vigiaI18n.locale(), { minimumFractionDigits: d, maximumFractionDigits: d })}${unit}`;
  const gb = (b) => b >= 1073741824 ? `${(b / 1073741824).toFixed(2)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`;

  // ---------- navegación ----------
  document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.nav[data-view]').forEach((n) => { n.classList.toggle('is-active', n === b); n.toggleAttribute('aria-current', n === b); });
    document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${b.dataset.view}`; });
    if (b.dataset.view === 'monitor') resize();
  }));

  // ---------- telemetría ----------
  // Solo se avisa cuando los datos dejan de llegar; si todo va bien no hace falta decirlo.
  let lastTs = 0;
  setInterval(() => {
    if (document.hidden) return;
    const s = Math.round((Date.now() - lastTs) / 1000);
    if (lastTs && s >= 5) { $('clock').hidden = false; $('clock').textContent = `Sin lecturas desde hace ${s} s`; }
  }, 1000);
  const hist = [];      // {t, ct, gt, cl}
  const MAX = 300;
  let win = 60;

  // 0 °C, negativos o 150+ no son lecturas reales (sensor sin driver): se tratan como «sin dato»
  const realTemp = (v) => (typeof v === 'number' && v > 1 && v < 150) ? v : null;
  function setTemp(el, v) {
    v = realTemp(v);
    el.textContent = fmt(v);
    const p = el.parentElement;
    p.classList.toggle('na', v == null);
    p.classList.toggle('warm', v != null && v >= 70 && v < 85);
    p.classList.toggle('hot', v != null && v >= 85);
    const unit = p.querySelector('small');
    if (unit) unit.hidden = v == null;   // sin lectura: «N/D», nunca «N/D °C» ni 0 °C
  }

  function render(s) {
    lastTs = Date.now(); window.vigiaLastTs = lastTs;
    $('clock').hidden = true;

    const c = s.cpu;
    $('cpu-name').textContent = c.name;
    setTemp($('cpu-temp'), c.temp);
    $('cpu-temp-na').hidden = realTemp(c.temp) != null;
    $('cpu-load').textContent = fmt(c.load, 0, ' %');
    $('cpu-clock').textContent = fmt(c.clockGhz, 2, ' GHz');
    $('cpu-cores').textContent = `${c.cores} / ${c.threads}`;

    const g = s.gpu;
    $('gpu-name').textContent = g ? g.name : 'No detectada';
    setTemp($('gpu-temp'), g ? g.temp : null);
    $('gpu-load').textContent = fmt(g && g.load, 0, ' %');
    $('gpu-clock').textContent = fmt(g && g.coreClockMhz, 0, ' MHz');
    $('gpu-vram').textContent = g && g.vramTotalGb ? `${fmt(g.vramUsedGb, 1)} / ${fmt(g.vramTotalGb, 1)} GB` : 'N/D';

    const r = s.ram;
    $('ram-kind').textContent = [r.type, r.speedMts ? `${r.speedMts} MT/s` : null].filter(Boolean).join(' · ') || 'Memoria del sistema';
    $('ram-used').textContent = fmt(r.usedGb, 1);
    $('ram-total').textContent = `/ ${fmt(r.totalGb, 0)} GB`;
    $('ram-bar').style.width = r.totalGb ? `${(r.usedGb / r.totalGb) * 100}%` : '0';
    $('ram-speed').textContent = r.speedMts ? `${r.speedMts} MT/s` : 'N/D';
    $('ram-lat').textContent = r.cl ? (r.profile ? `CL${r.cl}` : `≈ CL${r.cl}`) : 'N/D';
    $('ram-lat').title = r.cl && r.profile
      ? 'CL del perfil EXPO/XMP grabado en el módulo, el que coincide con la velocidad actual. Si cambiaste los tiempos a mano en la BIOS, allí está el valor real.'
      : r.profile
      ? 'La RAM va por encima de su velocidad de fábrica, pero ningún perfil EXPO/XMP del módulo da un único CL a esta velocidad. Mira el CL en la BIOS.'
      : 'Calculado con la velocidad actual y los datos de fábrica del módulo. Windows no deja leer el CL exacto; míralo en la BIOS.';
    $('ram-ch').textContent = r.channels === 1 ? 'Un canal' : r.channels >= 2 ? `${r.channels} canales` : 'N/D';
    $('ram-ch').title = r.channels === 1 && r.modules >= 2
      ? 'Todos los módulos están en el mismo canal: en la placa suelen ir en ranuras alternas (mira el manual) para ir en doble canal.'
      : r.channels ? (r.modules === 1 ? '1 módulo, según la placa (SMBIOS).' : `${r.modules} módulos, según la placa (SMBIOS).`) : 'La placa no dice en qué canal va cada módulo.';
    $('ram-temp').textContent = fmt(r.temp, 0, ' °C');
    $('ram-temp').title = r.temp == null ? 'Muchos módulos de RAM, sobre todo DDR4 y de portátil, no traen sensor de temperatura. Si el módulo lo trae, Vigia lo lee con el ayudante abierto.' : '';

    // solo se avisa cuando falta algo; con todo bien no hace falta decirlo
    // nunca se pide abrir Vigia como administrador: los grados los lee el servicio «Sensores de Vigia».
    // Solo si ese servicio falta o no responde Y esta copia puede repararlo se ofrece el botón: uno que no
    // hace nada es peor que no tenerlo.
    const pv = $('privilege'), fix = !s.elevated && !!s.sensorRepair;
    pv.hidden = !fix;
    if (fix && !pv.dataset.k) {
      const b = el('button', 'btn', 'Reparar'); b.type = 'button';
      // El botón se suelta solo: antes se quedaba gris para siempre y parecía que Vigia se había colgado.
      b.addEventListener('click', () => {
        busyBtn(b, true, 'Reparando…');
        send({ cmd: 'sensorRepair' });
        setTimeout(() => busyBtn(b, false, 'Reparar'), 8000);
      });
      pv.replaceChildren(el('strong', null, 'Sin grados del procesador'), 'Sensores de Vigia no está funcionando.', b);
      pv.dataset.k = '1';
    }
    const notes = (s.notes || []).filter((n) => !n.startsWith('Sin privilegios'));
    $('notes').hidden = notes.length === 0;
    $('notes').textContent = notes.join(' ');

    hist.push({ t: s.ts, ct: realTemp(c.temp), gt: g ? realTemp(g.temp) : null, cl: c.load });
    if (hist.length > MAX) hist.shift();
    draw();
    renderDrives(s.drives);
  }

  const driveRows = new Map();
  function renderDrives(drives) {
    const ul = $('drives');
    const live = new Set(drives.map((d) => d.letter));
    for (const [letter, row] of driveRows) {
      if (!live.has(letter)) { row.li.remove(); driveRows.delete(letter); }
    }
    drives.forEach((d, index) => {
      const pct = d.totalGb ? (d.usedGb / d.totalGb) * 100 : 0;
      let row = driveRows.get(d.letter);
      if (!row) {
        const li = document.createElement('li');
        li.className = 'drive';
        li.innerHTML = `<span class="letter"></span><div><span class="name"></span><div class="bar"><i></i></div></div><div class="nums"><b></b><span></span></div>`;
        li.querySelector('.letter').textContent = d.letter;
        row = { li, name: li.querySelector('.name'), bar: li.querySelector('.bar i'), free: li.querySelector('.nums b'), used: li.querySelector('.nums span') };
        driveRows.set(d.letter, row);
      }
      const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
      text(row.name, [d.label, d.model, d.temp != null ? `${fmt(d.temp)} °C` : null].filter(Boolean).join(' · '));
      const width = `${pct}%`;
      if (row.bar.style.width !== width) row.bar.style.width = width;
      row.bar.classList.toggle('full', pct >= 90);
      text(row.free, `${fmt(d.freeGb, 1)} GB libres`);
      text(row.used, `${fmt(d.usedGb, 1)} de ${fmt(d.totalGb, 1)} GB · ${pct.toFixed(0)} %`);
      if (ul.children[index] !== row.li) ul.insertBefore(row.li, ul.children[index] || null);
    });
  }

  // ---------- gráfica ----------
  const cv = $('chart');
  const ctx = cv.getContext('2d');
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function resize() {
    const r = cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, r.width * dpr);
    cv.height = Math.max(1, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  new ResizeObserver(resize).observe(cv);

  let chartFrame = 0;
  function draw() {
    if (chartFrame || document.hidden) return;
    chartFrame = requestAnimationFrame(() => { chartFrame = 0; paintChart(); });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

  function paintChart() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const padL = 34, padB = 20, padT = 6, pw = w - padL - 6, ph = h - padB - padT;
    const now = hist.length ? hist[hist.length - 1].t : Date.now();
    // Mientras no haya tanta historia como la ventana elegida, el eje se ajusta a lo que hay medido: antes la
    // gráfica salía casi vacía y la línea apretada a la derecha, con un «-60s» (o «-300s») que no era verdad.
    let first = now; for (const p of hist) if (p.t < first) first = p.t;
    const span = Math.max(10000, Math.min(win * 1000, now - first));
    const from = now - span;
    const pts = hist.filter((p) => p.t >= from);
    const ys = pts.flatMap((p) => [p.ct, p.gt]).filter((v) => v != null);
    const top = Math.max(100, Math.ceil((Math.max(0, ...ys) + 5) / 10) * 10);

    ctx.font = '11px JBMono, monospace';
    ctx.fillStyle = css('--fg-3');
    ctx.strokeStyle = css('--line');
    ctx.lineWidth = 1;
    for (let v = 0; v <= top; v += top / 4) {
      const y = padT + ph - (v / top) * ph;
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(padL, Math.round(y) + 0.5); ctx.lineTo(w - 6, Math.round(y) + 0.5); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillText(String(Math.round(v)), 4, y + 4);
    }
    ctx.fillText(`-${Math.round(span / 1000)}s`, padL, h - 4);

    const X = (t) => padL + ((t - from) / span) * pw;
    const Y = (v) => padT + ph - (Math.min(v, top) / top) * ph;
    const line = (key, color, fill) => {
      const seg = pts.filter((p) => p[key] != null);
      if (seg.length < 2) return;
      ctx.beginPath();
      seg.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p[key])) : ctx.moveTo(X(p.t), Y(p[key]))));
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      if (fill) {
        ctx.lineTo(X(seg[seg.length - 1].t), padT + ph); ctx.lineTo(X(seg[0].t), padT + ph); ctx.closePath();
        const g = ctx.createLinearGradient(0, padT, 0, padT + ph);
        g.addColorStop(0, color.replace(')', ' / 0.22)')); g.addColorStop(1, color.replace(')', ' / 0)'));
        ctx.fillStyle = g; ctx.fill();
      }
    };
    line('cl', css('--violet'), false);
    line('gt', css('--cyan'), false);
    line('ct', css('--amber'), true);
    if (!pts.some((p) => p.ct != null)) {
      ctx.fillStyle = css('--fg-3'); ctx.font = '13px Plex, sans-serif';
      ctx.fillText(window.vigiaI18n.t('Temperatura de CPU no disponible.'), padL + 12, padT + 20);
    }
  }

  // solo los botones de la gráfica (1 min / 5 min): antes valía cualquier .seg de la app (Equipo, ISO, Apps…) y la
  // ventana quedaba en NaN, la gráfica vacía y «Temperatura de CPU no disponible» con la temperatura a la vista
  document.querySelectorAll('#mon-win button[data-win]').forEach((b) => b.addEventListener('click', () => {
    const v = Number(b.dataset.win); if (!(v > 0)) return;
    document.querySelectorAll('#mon-win button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    win = v; draw();
  }));

  // ---------- limpieza ----------
  let targets = [];
  let lastRun = null;
  // por qué lo «con precaución» no se marca solo
  const CARE_WHY = {
    recycle: 'Con precaución: lo borrado de la Papelera no se recupera',
    downloads: 'Con precaución: son tus archivos. Solo entra lo que bajaste hace más de 30 días y no ha cambiado desde entonces. Va a la Papelera, así que se puede recuperar; el espacio se libera cuando la vacíes',
    d3d_cache: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra',
    nv_dx: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra', nv_gl: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra', amd_dx: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra', amd_dxc: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra', amd_vk: 'Con precaución: se regenera sola, así que no da más rendimiento; el juego vuelve a compilar los shaders y las primeras partidas pueden dar tirones. Con un juego abierto no se borra',
    wu_download: 'Con precaución: son actualizaciones ya instaladas; Windows las vuelve a bajar si le hacen falta. Si Windows Update está trabajando, no se tocan',
    crash_dumps: 'Con precaución: sirven para saber por qué se cerró un programa',
    wer: 'Con precaución: sirven para saber por qué falló Windows o un programa',
  };
  function renderTargets() {
    const ul = $('targets');
    if (!targets.length) return;
    ul.replaceChildren(...targets.map((t) => {
      const li = document.createElement('li');
      li.innerHTML = `<label><input type="checkbox"><span><span class="tname"></span><span class="path"></span></span><span class="size"></span></label>`;
      const cb = li.querySelector('input');
      const has = t.id === 'startup_left' ? t.files > 0 : t.bytes > 0;
      // lo «con precaución» (Papelera, shaders, volcados, informes de errores) no va marcado: lo decide cada uno
      // sin permisos para mirar dentro (C:\Windows\Temp): no se marca, pero se puede elegir; limpiar lo hace el ayudante
      cb.checked = has && t.care !== 'care'; cb.disabled = !has && !t.unread && !t.later; cb.dataset.id = t.id;
      cb.addEventListener('change', updateTotal);
      li.querySelector('.tname').textContent = t.name;
      // en trozos: la ruta no se traduce, el contador y el aviso cada uno por su lado
      li.querySelector('.path').append(el('span', null, t.path), ' · ',
        // sin permiso para mirar dentro no hay cuenta que dar: «0 archivos» sería mentira
        el('span', null, t.id === 'startup_left' ? `${t.files} entradas` : t.id === 'downloads' ? `${t.files} archivos y carpetas` : t.later ? 'Lo hace el instalador de Windows' : t.id === 'do_cache' && !t.unread ? 'Lo que Windows guarda para compartir actualizaciones' : t.unread ? 'Windows no deja mirar dentro sin permiso' : `${t.files} archivos`),
        );
      if (t.care === 'care') li.querySelector('.path').after(el('span', 'care-why', CARE_WHY[t.id] || 'Con precaución'));
      // sin permiso para mirar dentro, el hueco del tamaño se queda vacío: ya lo dice la línea de debajo
      li.querySelector('.size').textContent = (t.id === 'startup_left' || t.unread || t.later) ? '' : gb(t.bytes);
      return li;
    }));
    updateTotal();
  }
  function selected() { return [...document.querySelectorAll('#targets input:checked')].map((c) => c.dataset.id); }
  function updateTotal() {
    const ids = selected();
    const sum = targets.filter((t) => ids.includes(t.id)).reduce((a, t) => a + t.bytes, 0);
    $('clean-total').textContent = ids.length ? `${gb(sum)} se pueden liberar` : '';
    $('run').disabled = !ids.length;
  }
  $('scan').addEventListener('click', () => {
    $('scan').classList.add('busy'); $('scan').textContent = 'Analizando…';
    send({ cmd: 'cleanScan' });
  });
  // driver de los grados del procesador: solo con tu «sí»
  $('pawn-yes').addEventListener('click', () => { $('pawn-yes').disabled = true; $('pawn-msg').textContent = 'Instalando PawnIO…'; send({ cmd: 'pawnAnswer', yes: true }); });
  $('pawn-no').addEventListener('click', () => { $('pawn-ask').hidden = true; send({ cmd: 'pawnAnswer', yes: false }); });
  $('run').addEventListener('click', () => {
    $('run').disabled = true; $('run').textContent = 'Limpiando…';
    scanStart('storage', 'Limpiando archivos…');
    send({ cmd: 'cleanRun', ids: selected() });
  });

  // ---------- utilidades DOM ----------
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const stat = (label, value, extra) => { const d = el('div'); d.append(el('dt', null, label), el('dd', null, value)); if (extra) d.append(extra); return d; };
  const LV = { ok: 'Bien', info: 'Aviso', warn: 'Revisar', bad: 'Problema' };
  // el idioma puede cambiar con la app abierta: el formato se elige en cada llamada, no al cargar
  const nfs = {};
  const num = (v) => { const l = window.vigiaI18n.locale(); return (nfs[l] ||= new Intl.NumberFormat(l, { useGrouping: 'always', maximumFractionDigits: 0 })).format(Number(v)); };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const LVN = { ok: ['bien', 'bien'], info: ['aviso', 'avisos'], warn: ['para revisar', 'para revisar'], bad: ['problema', 'problemas'] };

  // ---------- salud de discos ----------
  const busyLabels = new WeakMap();
  const busyBtn = (b, on, txt) => {
    if (on && !busyLabels.has(b)) busyLabels.set(b, b.textContent);
    if (!on) busyLabels.delete(b);
    b.classList.toggle('busy', on); b.disabled = on; if (txt) b.textContent = txt;
  };
  function releaseBusy(root = document) {
    for (const b of root.querySelectorAll('button.busy')) if (busyLabels.has(b)) busyBtn(b, false, busyLabels.get(b));
  }
  $('h-scan').addEventListener('click', () => { busyBtn($('h-scan'), true, 'Escaneando…'); send({ cmd: 'healthScan' }); });
  // ---------- Red: medir (sin permisos) y devolver ajustes tocados por otros programas (con copia) ----------
  const ms = (v) => (v == null ? '—' : `${num(v)} ms`);
  // Arriba, una sola tarjeta con lo que importa: si hay conexión, qué DNS usas y cuál fue el más rápido (si ya se analizó).
  // Debajo, la lista de DNS por velocidad y, al lado, los datos de la tarjeta de red. Los ajustes, plegados al final.
  let netA = null, netDnsName = null, netBench = null, lastNetChecks = [], lastNetUndo = null, netOp = 'fix';
  const dnsIs = (r, a) => !!a && !!a.dns.length && (a.dns[0] === r.primary || a.dns[0] === r.secondary);
  function netDnsBtn(id, label, confirmTxt) {
    const b = el('button', 'btn btn-sm', label);
    b.title = 'Guarda el DNS de ahora; lo recuperas con «Volver al DNS de antes».';
    bkArm(b, label, confirmTxt, () => { busyBtn(b, true, 'Cambiando…'); netOp = 'dns'; send({ cmd: 'netSetDns', id }); });
    return b;
  }
  // Arriba, tres columnas: conexión, tu DNS (con su botón de volver) y velocidad. Sin ping (orden del dueño).
  // «Medir mi red» es el único botón: con la animación prueba los DNS y luego la velocidad; al terminar salen los dos.
  let netAll = false, netSpeed = null, netAt = 0, netManual = null;
  const NET_FRESH = 30 * 60 * 1000;   // como Drivers: al entrar mide sola si no hay medida de la última media hora
  const mbps = (v) => `${v < 10 ? new Intl.NumberFormat(window.vigiaI18n.locale(), { maximumFractionDigits: 1 }).format(v) : num(Math.round(v))} Mb/s`;
  function netSpeedCol(col) {
    const sp = col('Velocidad'), r = netSpeed;
    if (!r) sp.append(el('strong', 'nh-muted', 'Sin medir'));
    else if (!r.ok) sp.append(el('strong', 'nh-muted', 'No se pudo medir'), el('span', 'nh-sub', r.error || ''));
    else {
      const v = el('div', 'nh-speed');
      const one = (k, x) => { const d = el('div'); d.append(el('strong', null, x == null ? '—' : mbps(x)), el('span', 'nh-sub', k)); return d; };
      v.append(one('Bajada', r.downMbps), one('Subida', r.upMbps));
      sp.append(v);
      // Contra qué se midió: una velocidad sin saber el servidor no se puede comparar con ningún otro medidor.
      if (r.server) sp.append(el('span', 'nh-sub', `Medido contra ${r.server}`));
      if (r.error) sp.append(el('span', 'nh-sub', r.error));
    }
    return sp;
  }
  function renderNetHero() {
    const box = $('net-hero'), a = netA;
    const col = (k, cls) => { const c = el('div', `nh-col${cls ? ` ${cls}` : ''}`); c.append(el('span', 'nh-k', k)); return c; };
    const st = col('Conexión', 'nh-state');
    if (!a) { box.className = 'net-card net-hero lv-warn'; st.append(el('strong', null, 'Sin conexión'), el('span', 'nh-sub', 'No hay ningún cable ni Wi‑Fi conectado a internet.')); box.replaceChildren(st); return; }
    box.className = 'net-card net-hero lv-ok';
    st.append(el('strong', null, 'Conectado'), el('span', 'nh-sub', `${a.kind === 'wifi' ? 'Wi‑Fi' : a.kind === 'ethernet' ? 'Cable' : 'Otra'}${a.linkMbps ? ` · ${num(a.linkMbps)} Mb/s` : ''}`));
    const mine = col('Tu DNS');
    const benchName = netBench && (netBench.rows.find((r) => r.id !== 'current' && dnsIs(r, a)) || {}).name;
    const name = a.dnsManual ? (benchName || netDnsName || (a.dnsPrivate ? 'Uno de tu red' : 'Puesto a mano')) : 'Automático (del router)';
    mine.append(el('strong', null, name), el('span', 'nh-ip', a.dns.length ? a.dns.join(' · ') : '—'));
    const act = el('div', 'nh-act'), u = lastNetUndo;
    // «Quitar DNS»: todas las conexiones (IPv4 e IPv6) vuelven a los DNS del router; los de tu propia red no se tocan
    const quit = (netManual || []).filter((m) => !m.private);
    if (quit.length) {
      const qb = el('button', 'btn btn-sm', 'Quitar DNS'); qb.id = 'net-dns-clear';
      qb.title = 'Quita los DNS puestos a mano y vuelven los de tu router, como viene Windows.';
      qb.addEventListener('click', async () => {
        const t = (x) => window.vigiaI18n.t(x);
        const lines = quit.map((m) => '• ' + t(m.name) + (m.v6 ? ' (IPv6)' : '') + ': ' + m.servers.join(', ')).join('\n');
        if (!(await ask('Quitar DNS', `${t('Vuelven los DNS de tu router en:')}\n\n${lines}\n\n${t('Vigia guarda antes los de ahora; los recuperas con «Volver al DNS de antes».')}`, 'Quitar DNS'))) return;
        busyBtn(qb, true, 'Quitando…'); netOp = 'dns'; send({ cmd: 'netClearDns' });
      });
      act.append(qb);
    }
    if (u) {
      const ub = el('button', 'btn btn-sm', 'Volver al DNS de antes'); ub.id = 'net-dns-undo';
      ub.addEventListener('click', () => { busyBtn(ub, true, 'Volviendo…'); netOp = 'dns'; send({ cmd: 'netUndoDns' }); });
      act.append(ub);
    }
    if (act.childNodes.length) mine.append(act);
    box.replaceChildren(st, mine, netSpeedCol(col));
  }
  function renderNetInfo(p) {
    netA = p.adapter; if ('dnsName' in p) netDnsName = p.dnsName;
    if ('undo' in p) lastNetUndo = p.undo;
    if ('manual' in p) netManual = p.manual;
    renderNetHero();
    const box = $('net-adapter'), a = p.adapter;
    if (!a) box.replaceChildren(el('h2', null, 'Tu conexión'), el('p', 'net-note', 'Sin conexión.'));
    else {
      const kv = el('dl', 'net-kv');
      const add = (k, v) => { const d = el('div'), dd = el('dd', null, v); dd.title = v; d.append(el('dt', null, k), dd); kv.append(d); };
      add('Tarjeta', a.description);
      if (a.ipv4) add('IP', a.ipv4);
      if (a.gateway) add('Router', a.gateway);
      // el DNS ya sale arriba («Tu DNS»): aquí no se repite
      // arreglos rápidos de siempre, sin ruido: vaciar la caché de DNS (sin permisos) y renovar la IP (si la da el router)
      const tools = el('div', 'net-tools');
      const fl = el('button', 'btn btn-sm net-tool', 'Vaciar DNS'); fl.id = 'net-flush';
      fl.title = 'Windows olvida las direcciones que tenía guardadas y las vuelve a buscar. Sirve si una web o un juego no carga después de cambiar el DNS. No toca nada más.';
      fl.addEventListener('click', () => { busyBtn(fl, true, 'Vaciando…'); netOp = 'dns'; send({ cmd: 'netFlush' }); });
      tools.append(fl);
      if (a.dhcp) {
        const rn = el('button', 'btn btn-sm net-tool', 'Renovar IP'); rn.id = 'net-renew';
        rn.title = 'Pide al router que confirme tu dirección. Normalmente no corta la conexión. Pide permiso de administrador.';
        bkArm(rn, 'Renovar IP', '¿Seguro? Renovar', () => { busyBtn(rn, true, 'Renovando…'); netOp = 'dns'; send({ cmd: 'netRenew' }); });
        tools.append(rn);
      }
      box.replaceChildren(el('h2', null, 'Tu conexión'), kv, tools);
    }
    if (netBench) renderNetDns(netBench, true);
    // abierto solo lo que afecta; lo cambiado sin efecto, plegado; lo que está como viene, en una línea
    const cb = $('net-checks'), ul = el('ul', 'net-rows'), all = p.checks || [];
    const row = (c) => {
      const li = el('li', `net-row lv-${c.level}`), h = el('div', 'net-row-head');
      h.append(el('span', 'dot'), el('strong', null, c.title));
      li.append(h, el('p', null, c.detail));
      if (c.fix) {
        const lbl = 'Dejarlo como viene en Windows';
        const b = el('button', 'btn btn-sm', lbl);
        b.title = 'Guarda copia antes; se deshace desde Copias.';
        bkArm(b, lbl, '¿Seguro? Cambiar', () => { busyBtn(b, true, 'Cambiando…'); netOp = 'fix'; send({ cmd: 'netFix', id: c.fix }); });
        li.append(b);
      }
      return li;
    };
    const line = (cls, label, list) => {
      const li = el('li', `net-row ${cls}`), h = el('div', 'net-row-head');
      h.append(el('span', 'dot'), el('span', null, label), el('span', 'net-fine-list', list.map((c) => c.title).join(' · ')));
      li.append(h); return li;
    };
    const hurt = all.filter((c) => c.level === 'warn' || c.level === 'bad');
    hurt.forEach((c) => ul.append(row(c)));
    if (all.length && !hurt.length) { const li = el('li', 'net-row net-allok lv-ok'), h = el('div', 'net-row-head'); h.append(el('span', 'dot'), el('strong', null, 'Nada que arreglar: ningún ajuste de red te frena.')); li.append(h); ul.append(li); }
    const other = all.filter((c) => c.level === 'info');
    if (other.length) {
      const li = line('net-fine net-other lv-info', 'Cambiados, sin efecto', other);
      const d = el('details', 'net-more'), sm = el('summary', null, 'Ver qué son'), inner = el('ul', 'net-rows');
      other.forEach((c) => inner.append(row(c)));
      d.append(sm, inner); d.addEventListener('toggle', () => { sm.textContent = d.open ? 'Ocultar' : 'Ver qué son'; }); li.append(d); ul.append(li);
    }
    const fine = all.filter((c) => c.level === 'ok');
    if (fine.length) ul.append(line('net-fine lv-ok', 'Como viene en Windows', fine));
    const keep = $('net-fix-msg');
    const m = el('p', 'sec-msg'); m.id = 'net-fix-msg'; if (keep) { m.textContent = keep.textContent; m.className = keep.className; }
    if (all.length || !p.measureOnly) cb.replaceChildren(el('h2', null, 'Ajustes de red'), ...(all.length ? [ul] : [el('p', 'empty', 'Leyendo…')]), m);
  }
  function renderNetDns(b, quiet) {
    netBench = b;
    $('net-dns').hidden = false;
    if (!quiet) renderNetHero();
    const a = netA, can = !(a && a.dnsManual && a.dnsPrivate);
    const okRows = b.rows.filter((r) => r.median != null).sort((x, y) => x.median - y.median);
    const rows = [...okRows, ...b.rows.filter((r) => r.median == null)];
    const top = Math.max(...okRows.map((r) => r.median), 1);
    const ol = el('ol', 'dns-rank');
    rows.forEach((r, i) => {
      const bad = r.median == null || r.fails * 4 > r.tries, use = a ? dnsIs(r, a) : r.current;
      const li = el('li', `dns-row${bad ? ' is-bad' : ''}${use ? ' is-current' : ''}${i === 0 && !bad ? ' is-best' : ''}`);
      const who = el('div', 'dns-who');
      const ip = el('span', null, r.primary); if (r.secondary) ip.title = `${r.primary} · ${r.secondary}`;
      who.append(el('strong', null, r.name), ip);
      const bar = el('div', 'dns-bar'), fill = el('i'); if (r.median != null) { fill.style.width = `${Math.max(6, Math.round(r.median / top * 100))}%`; bar.append(fill); }
      const val = el('span', 'dns-ms', r.median == null ? 'no responde' : ms(r.median));
      if (r.fails) val.title = `${r.fails} de ${r.tries} preguntas sin respuesta`;
      const end = el('div', 'dns-end');
      if (use) end.append(el('span', 'dns-tag', 'En uso'));
      else if (can && !bad && r.id !== 'current') { const ub = netDnsBtn(r.id, 'Usar', `¿Usar ${r.name}?`); if (r.id !== b.best) ub.classList.add('dns-quiet'); end.append(ub); }
      li.append(el('span', 'dns-n', String(i + 1)), who, bar, val, end);
      ol.append(li);
    });
    $('net-dns-body').replaceChildren(el('p', 'net-verdict', b.note), ol);
  }
  // «Medir mi red»: DNS primero (segundos) y después la velocidad (unos 16 s); la animación tapa la sección hasta el final
  function renderNetRun() {
    const b = $('net-run');
    b.disabled = netAll; b.classList.toggle('busy', netAll);
    b.textContent = netAll ? 'Midiendo…' : netBench || netSpeed ? 'Medir otra vez' : 'Medir mi red';
  }
  $('net-run').title = 'Prueba qué DNS contesta antes y mide tu bajada y subida con el servidor de velocidad de Cloudflare (unos 20 s). No cambia nada; gasta datos según tu velocidad (como mucho 300 MB).';
  $('net-run').addEventListener('click', () => {
    if (netAll) return;
    netAll = true; renderNetRun();
    scanStart('net', 'Probando los DNS…', 'net');
    send({ cmd: 'netDnsBench' });
  });
  function netDnsDone(b) {
    renderNetDns(b);
    if (!netAll) return;
    scanStart('net', 'Midiendo la velocidad…', 'net');
    send({ cmd: 'netSpeed' });
  }
  function netSpeedDone(r) {
    netSpeed = r; netAll = false; netAt = Date.now();
    renderNetRun(); renderNetHero(); scanEnd('net');
  }
  function netEnter() { if (!netAll && Date.now() - netAt > NET_FRESH) $('net-run').click(); }
  renderNetRun();

  // Detalles SMART plegados para no recargar la tarjeta; se abren solos si el disco pide vigilarlo (las alertas no se esconden).
  // Lo que el usuario abre o cierra se respeta al volver a escanear.
  const healthOpen = new Map();
  function renderHealth(list) {
    busyBtn($('h-scan'), false, 'Escanear de nuevo');
    const box = $('health-list');
    if (!list.length) { box.replaceChildren(el('p', 'empty', 'No se encontraron discos.')); return; }
    box.replaceChildren(...list.map((d) => {
      const c = el('article', `hcard lv-${d.level}`);
      const head = el('header', 'hcard-head');
      const who = el('div', 'who');
      who.append(el('strong', null, d.model), el('span', null, [d.bus, d.media, `${num(d.sizeGb)} GB`].join(' · ')));
      head.append(el('span', 'letter', d.letters.join(' ') || '—'), who, el('span', 'pill', d.verdict));
      const st = el('dl', 'stats');
      const temp = d.temp != null ? `${fmt(d.temp)} °C` : 'N/D';
      const tempBox = stat('Temperatura', temp);
      if (d.warnTemp) tempBox.append(el('span', 'meta-sm', `alerta a ${fmt(d.warnTemp)} °C`));
      st.append(tempBox);
      if (d.lifePct != null) {
        const bar = el('div', 'life'); const i = el('i'); i.style.width = `${d.lifePct}%`;
        if (d.lifePct <= 10) i.style.background = 'var(--hot)'; bar.append(i);
        st.append(stat('Vida restante', `${fmt(d.lifePct)} %`, bar));
      } else if (d.media !== 'HDD') st.append(stat('Vida restante', 'N/D'));   // los discos mecánicos no llevan contador de desgaste: su salud son los sectores de abajo
      st.append(stat('Horas encendido', d.powerOnHours != null ? `${num(d.powerOnHours)} h` : 'N/D'));
      st.append(stat('Encendidos', d.powerCycles != null ? num(d.powerCycles) : 'N/D'));
      st.append(stat('Escrito', d.writtenTb != null ? `${fmt(d.writtenTb, 1)} TB` : 'N/D'));
      if (d.availableSpare != null || d.bus === 'NVMe') st.append(stat('Reserva', d.availableSpare != null ? `${fmt(d.availableSpare)} % (mín. ${fmt(d.spareThreshold)})` : 'N/D'));   // solo los NVMe la tienen
      c.append(head, st);
      const notes = [...d.issues, ...d.attributes.filter((a) => a.hint).map((a) => a.hint)];
      if (d.attributes.length || notes.length) {
        const key = `${d.model}|${d.letters.join(' ')}`;
        const det = el('details', 'hdet');
        det.open = healthOpen.has(key) ? healthOpen.get(key) : d.level === 'warn' || d.level === 'bad';
        det.addEventListener('toggle', () => healthOpen.set(key, det.open));
        det.append(el('summary', null, 'Detalles'));
        if (d.attributes.length) {
          const ul = el('ul', 'attrs');
          d.attributes.forEach((a) => { const li = el('li', `lv-${a.level}`); li.title = a.hint || ''; li.append(el('span', null, a.name), el('b', null, num(a.raw))); ul.append(li); });
          det.append(ul);
        }
        if (notes.length) { const ul = el('ul', 'issues'); notes.forEach((t) => ul.append(el('li', null, t))); det.append(ul); }
        c.append(det);
      }
      return c;
    }));
  }

  // ---------- optimizar ----------
  let optBusy = false;
  let optAnalyzing = false;
  $('o-analyze').addEventListener('click', () => { if (optBusy || optAnalyzing) return; optAnalyzing = true; busyBtn($('o-analyze'), true, 'Analizando…'); send({ cmd: 'optStatus', analyze: true }); });
  $('op-cancel').addEventListener('click', () => { $('op-cancel').disabled = true; send({ cmd: 'optCancel' }); });
  function renderOpt(s) {
    if (optAnalyzing && !s.analysisRequested) return; // una lectura anterior no termina el análisis pendiente
    optAnalyzing = false;
    busyBtn($('o-analyze'), false, 'Analizar');
    $('o-analyze').disabled = optBusy;
    const ul = $('vols');
    ul.replaceChildren(...s.volumes.map((v) => {
      const li = el('li', 'vol');
      const who = el('div');
      const meta = el('div', 'meta'); meta.append(el('span', null, v.media), ' · ', el('span', null, v.action));   // por separado: así se traduce cada parte
      who.append(el('span', 'name', v.label), meta);
      const last = el('dl', 'col'); last.append(stat('Última vez', v.lastRun || 'Sin registro'));
      const frag = el('dl', 'col frag');
      if (v.media === 'HDD') frag.append(stat('Fragmentación', v.fragmented != null ? `${v.fragmented} %` : v.analysisError || 'Sin analizar'));
      else if (v.media === 'SSD') frag.append(stat('TRIM', s.trim === true ? 'Activado' : s.trim === false ? 'Apagado en Windows' : 'N/D'));
      // espacio libre: los SSD y Windows necesitan margen; por debajo del 10 % (o 20 GB en C:) se marca, igual que en Sugerencias
      const pct = v.totalGb > 0 ? Math.round(v.freeGb / v.totalGb * 100) : null;
      const low = pct != null && (pct < 10 || (/^C/i.test(v.letter) && v.freeGb < 20));
      const free = el('dl', `col free${low ? ' low' : ''}`);
      free.append(stat('Espacio libre', pct == null ? 'N/D' : `${fmt(v.freeGb)} GB (${pct} %)`));
      const b = el('button', 'btn primary', 'Optimizar');
      b.disabled = optBusy;
      b.addEventListener('click', () => startOpt(v));
      li.append(el('span', 'letter', v.letter), who, free, last, frag, b);
      return li;
    }));
    $('sched').textContent = s.scheduled ? '' : 'La optimización semanal automática de Windows está apagada.';
    $('sched').hidden = !!s.scheduled;
  }
  function startOpt(v) {
    optBusy = true;
    document.querySelectorAll('.vol .btn').forEach((b) => { b.disabled = true; });
    $('o-analyze').disabled = true;
    $('oprun').hidden = false; $('op-cancel').disabled = false;
    $('op-title').textContent = `${v.action} en ${v.letter} ${v.label}`;
    $('op-bar').style.width = '0'; $('op-bar').parentElement.classList.add('indet');
    $('op-line').textContent = 'Iniciando…'; $('op-result').textContent = '';
    send({ cmd: 'optRun', letter: v.letter });
  }

  // ---------- diagnóstico ----------
  // Arriba solo lo que pide atención (avisos y fallos de eventos, cierres en cadena, seguridad apagada) y una línea con lo
  // que está bien. Lo informativo (cierres sueltos, avisos de servicios, lo que no se pudo leer) va plegado en «Más detalles».
  $('d-run').addEventListener('click', () => { busyBtn($('d-run'), true, 'Revisando…'); send({ cmd: 'diagRun' }); send({ cmd: 'secGet' }); });
  let dgDiag = null, dgSec = null, dgPos = null, dgHot = [];
  const hotLv = (l) => l === 'bad' || l === 'warn';
  const secOk = (s) => s.running && s.realTime;

  // ---------- antivirus (Microsoft Defender) ----------
  // Vigia no trae antivirus propio: muestra si Defender protege y, si otra herramienta lo apagó, lo vuelve a encender con copia.
  // Protegiendo: la tarjeta va plegada en «Más detalles». Apagado: sube arriba, encima de la lista.
  let secBusy = false;
  function renderSec(s) {
    dgSec = s;
    const box = $('sec'); box.hidden = false;
    const ok = secOk(s);
    const dst = ok || s.others.length ? $('dg-more-body') : $('dg-top');
    if (box.parentElement !== dst) dst.prepend(box);
    box.className = `card sec ${ok ? 'lv-ok' : s.others.length ? 'lv-info' : 'lv-bad'}`;
    const body = [];
    const age = s.sigAgeDays == null ? '' : s.sigAgeDays === 0 ? ' Firmas de hoy.' : ` Firmas de hace ${plural(s.sigAgeDays, 'día', 'días')}.`;
    if (ok) body.push(el('p', null, `Microsoft Defender te está protegiendo.${age}`));
    else if (s.others.length) body.push(el('p', null, `Te protege ${s.others.join(', ')}. Defender se queda en pausa para no chocar.`));
    else if (s.needsReboot) body.push(el('p', null, 'Ya no hay nada que lo bloquee. Falta reiniciar el PC para que arranque.'));
    else if (s.running) body.push(el('p', null, 'Defender está encendido, pero la protección en tiempo real está apagada.'));
    else body.push(el('p', null, 'Microsoft Defender está apagado y no hay otro antivirus. Ahora mismo nada vigila lo que descargas o abres.'));
    if (!ok && s.blocks.length && !s.others.length) {
      const ul = el('ul', 'sec-why'); s.blocks.forEach((b) => ul.append(el('li', null, b.label))); body.push(el('p', 'sec-h', 'Lo que lo tiene apagado:'), ul);
    }
    const acts = el('div', 'sec-acts');
    if (!ok && !s.others.length && s.blocks.length) {
      const b = el('button', 'btn', 'Activar Defender');
      b.title = 'Guarda una copia, quita las reglas que lo apagan y deja sus servicios como vienen de fábrica. Después hay que reiniciar.';
      bkArm(b, 'Activar Defender', '¿Seguro? Activar', () => { secBusy = true; busyBtn(b, true, 'Activando…'); send({ cmd: 'secEnable' }); });
      acts.append(b);
    }
    if (s.canScan) {
      const b = el('button', 'btn', 'Actualizar y analizar');
      b.addEventListener('click', () => { secBusy = true; busyBtn(b, true, 'Analizando…'); send({ cmd: 'secScan' }); });
      acts.append(b);
    }
    const msg = el('p', 'sec-msg'); msg.id = 'sec-msg';
    const keep = $('sec-msg'); if (keep && (secBusy || keep.dataset.keep)) { msg.textContent = keep.textContent; msg.dataset.keep = keep.dataset.keep || ''; }
    box.replaceChildren(el('strong', null, 'Antivirus'), ...body, acts, msg);
    renderDiagTop();
  }

  // Estado de seguridad de Windows: solo lectura. Los botones abren la página de Windows donde se cambia; Vigia no lo cambia solo.
  let mitBusy = false;   // el aviso de «Volver a encenderla» va debajo de la lista de arriba
  const SEC_OPEN = { threat: 'Abrir protección antivirus', apps: 'Abrir Seguridad de Windows', network: 'Abrir firewall', device: 'Abrir seguridad del dispositivo', update: 'Abrir Windows Update', bitlocker: 'Abrir cifrado', uac: 'Abrir control de cuentas' };
  function keepMsg(id) { const old = $(id), m = el('p', 'sec-msg'); m.id = id; if (old) { m.textContent = old.textContent; m.className = old.className; } return m; }
  function posLi(x, cls) {
    const li = el('li', `${cls} lv-${x.level}`);
    const head = el('div', 'crash-head');
    head.append(el('span', 'dot'), el('strong', null, x.label));
    if (x.managed) head.append(el('span', 'crash-kind', 'Lo fija una directiva'));
    li.append(head, el('p', null, x.detail));
    if (x.items && x.items.length) { const il = el('ul', 'sec-why'); x.items.slice(0, 30).forEach((i) => il.append(el('li', null, i))); li.append(il); }
    if (x.open === 'cpumit' && x.level !== 'ok') {
      const b = el('button', 'btn', 'Volver a encenderla');
      b.title = 'Vigia la vuelve a encender guardando antes una copia.';
      bkArm(b, 'Volver a encenderla', '¿Seguro? Encender', () => { mitBusy = true; busyBtn(b, true, 'Encendiendo…'); send({ cmd: 'secMit' }); });
      li.append(b);
    } else if (x.open && x.level !== 'ok') {
      const b = el('button', 'btn', SEC_OPEN[x.open] || 'Abrir');
      b.addEventListener('click', () => send({ cmd: 'secOpen', page: x.open }));
      li.append(b);
    }
    return li;
  }
  function renderSecPos(list) {
    dgPos = list || [];
    const box = $('secpos'), rest = dgPos.filter((x) => x.level === 'info');
    box.hidden = !rest.length;
    box.className = 'card sec lv-info';
    const ul = el('ul', 'secpos'); rest.forEach((x) => ul.append(posLi(x, 'crash')));
    box.replaceChildren(el('strong', null, 'Seguridad de Windows'), ul);
    renderDiagTop();
  }

  function crashLi(c) {
    const MS = { es: 'ene feb mar abr may jun jul ago sept oct nov dic', en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec', pt: 'jan fev mar abr mai jun jul ago set out nov dez', fr: 'janv févr mars avr mai juin juil août sept oct nov déc', de: 'Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez.' };
    const when = (t) => { const d = new Date(t); const m = (MS[window.vigiaI18n.lang] || MS.es).split(' ')[d.getMonth()]; return `${d.getDate()} ${m}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const li = el('li', `crash lv-${c.level}`);
    const head = el('div', 'crash-head');
    head.append(el('span', 'dot'), el('strong', null, c.app), el('span', 'crash-kind', c.kind),
      el('span', 'crash-when', c.count > 1 ? `${c.count} cierres · el último: ${when(c.last)}` : when(c.last)));
    const body = el('div', 'crash-body');
    body.append(el('p', null, c.why));
    if (c.hardware) body.append(el('p', 'crash-hw', 'A esa misma hora Windows registró un error de hardware (WHEA), así que lo más probable es que la causa sea el equipo y no el programa.'));
    const fx = el('p', 'crash-fix'); fx.append(el('b', null, 'Qué hacer'), ' ', el('span', null, c.fix)); body.append(fx);   // en dos nodos: cada uno se traduce
    if (c.tech.length) {
      const det = el('details'); det.append(el('summary', null, 'Datos técnicos'));
      const ul = el('ul'); c.tech.forEach((x) => ul.append(el('li', null, x))); det.append(ul); body.append(det);
    }
    li.append(head, body);
    return li;
  }
  function renderCrashes(list, days) {
    days = Math.max(1, Math.min(7, days || 7));
    const now = Date.now(), cutoff = now - days * 86400000;
    list = (list || []).filter((c) => { const t = new Date(c.last).getTime(); return t >= cutoff && t <= now; });
    dgHot = list.filter((c) => hotLv(c.level));   // cierres en cadena o con error de hardware: arriba
    const rest = list.filter((c) => !hotLv(c.level));
    $('crashes').hidden = false;
    if (!list.length) { $('crash-list').replaceChildren(el('li', 'crash lv-ok', `Nada se cerró de golpe en los últimos ${days} días.`)); return; }
    $('crashes').hidden = !rest.length;
    $('crash-list').replaceChildren(...rest.map(crashLi));
  }
  // arriba, todo con la misma forma de fila (punto, título, explicación y su botón)
  function findingBlock(i) {
    const li = el('li', `crash lv-${i.level}`), head = el('div', 'crash-head'), body = el('div', 'crash-body');
    head.append(el('span', 'dot'), el('strong', null, i.title));
    body.append(el('p', null, i.detail));
    if (i.examples.length) {
      const det = el('details'); det.append(el('summary', null, `Ver ${plural(i.examples.length, 'detalle', 'detalles')}`));
      const ul = el('ul'); i.examples.forEach((x) => { const [what, why] = x.split('\n'); const li2 = el('li', null, what); if (why) li2.append(el('span', 'ex-why', why)); ul.append(li2); }); det.append(ul); body.append(det);
    }
    li.append(head, body);
    return li;
  }
  function findingLi(i) {
    const li = el('li', `finding lv-${i.level}`);
    const body = el('div'); body.append(el('p', null, i.detail));
    if (i.examples.length) {
      const det = el('details'); det.append(el('summary', null, `Ver ${plural(i.examples.length, 'detalle', 'detalles')}`));
      // «qué pasó» arriba y, si Vigia sabe qué es, la explicación en simple debajo (separadas por un salto de línea)
      const ul = el('ul'); i.examples.forEach((x) => { const [what, why] = x.split('\n'); const li2 = el('li', null, what); if (why) li2.append(el('span', 'ex-why', why)); ul.append(li2); }); det.append(ul); body.append(det);
    }
    li.append(el('span', 'dot'), el('strong', null, i.title), body);
    return li;
  }
  function renderDiag(r) {
    dgDiag = r;
    busyBtn($('d-run'), false, 'Analizar');
    renderCrashes(r.crashes, r.days);
    const s = r.system;
    const up = s.uptimeHours >= 48 ? `${Math.round(s.uptimeHours / 24)} días` : `${fmt(s.uptimeHours, 0)} h`;
    $('diag-sub').textContent = `Últimos ${r.days} días · ${s.os} · encendido hace ${up} · revisado a las ${new Date(r.ts).toLocaleTimeString(window.vigiaI18n.locale(), { hour: '2-digit', minute: '2-digit' })}`;
    // lo informativo, plegado; el antivirus ya tiene su tarjeta
    const info = r.items.filter((i) => i.level === 'info' && !(dgSec && i.title === 'Antivirus'));
    $('findings').hidden = !info.length;
    $('findings').replaceChildren(...info.map(findingLi));
    renderDiagTop();
  }
  // arriba: cuántas cosas piden atención y la línea de lo que está bien
  function renderDiagTop() {
    if (!dgDiag) return;
    const order = { bad: 0, warn: 1 };
    const items = dgDiag.items.filter((i) => !(dgSec && i.title === 'Antivirus'));
    const rows = [
      ...items.filter((i) => hotLv(i.level)).map((i) => ({ lv: i.level, li: () => findingBlock(i) })),
      ...dgHot.map((c) => ({ lv: c.level, li: () => crashLi(c) })),
      ...(dgPos || []).filter((x) => hotLv(x.level)).map((x) => ({ lv: x.level, li: () => posLi(x, 'crash dg-pos') })),
    ].sort((a, b) => order[a.lv] - order[b.lv]);
    const secBad = !!dgSec && !secOk(dgSec) && !dgSec.others.length;
    const n = rows.length + (secBad ? 1 : 0);
    const todo = $('dg-todo'); todo.hidden = !rows.length; todo.replaceChildren(...rows.map((x) => x.li()));
    // lo que está bien, en una línea: sin «Reinicio pendiente» ni «Reloj del sistema» (bien, no dicen nada) y el firewall en una sola palabra
    const QUIET = new Set(['Reinicio pendiente', 'Reloj del sistema']);
    const fine = items.filter((i) => i.level === 'ok' && !QUIET.has(i.title)).map((i) => i.title);
    if (dgSec && secOk(dgSec)) fine.push('Antivirus');
    const pos = dgPos || [], fw = pos.filter((x) => x.label.startsWith('Firewall'));
    pos.filter((x) => x.level === 'ok' && !x.label.startsWith('Firewall')).forEach((x) => fine.push(x.label));
    if (fw.length && fw.every((x) => x.level === 'ok')) fine.push('Firewall');
    const sum = $('dg-sum'), worst = secBad || rows.some((x) => x.lv === 'bad') ? 'bad' : n ? 'warn' : 'ok';
    sum.dataset.tone = worst;
    const head = el('div', 'dg-sum-head');
    head.append(el('span', 'dot'), el('strong', null, n ? (n === 1 ? '1 cosa para revisar' : `${n} cosas para revisar`) : 'Todo en orden'));
    // lo que está bien, contado en una línea; la lista solo si se abre
    const ok = el('details', 'dg-ok');
    if (fine.length) {
      ok.append(el('summary', null, fine.length === 1 ? '1 comprobación sin problemas' : `${fine.length} comprobaciones sin problemas`));
      const list = el('p', 'dg-ok-list'); fine.forEach((t) => list.append(el('span', 'dg-ok-i', t))); ok.append(list);
    }
    sum.replaceChildren(head, ...(fine.length ? [ok] : []));
  }

  // ---------- sugerencias ----------
  // Se revisa una vez al abrir la ventana (unos 2 s de pings y lecturas) y cuando se pide; nunca con la ventana oculta.
  const GO = { net: 'Abrir Red', health: 'Abrir Salud de discos', storage: 'Abrir Almacenamiento', mem: 'Abrir Memoria', tweaks: 'Abrir Ajustes' };
  let sugDone = false;
  // botones que llevan justo a donde se arregla lo que Vigia no cambia (Suggestion.Acts); las páginas las decide Vigia por clave
  const ACT = {
    'view:mem': 'Abrir Memoria',
    'view:net': 'Medir la red otra vez', 'view:bios': 'Ver cómo hacerlo en la BIOS', 'view:startup': 'Abrir Inicio de Windows',
    'tool:network': 'Abrir Conexiones de red', 'tool:taskmgr': 'Abrir el Administrador de tareas', 'tool:startupapps': 'Abrir Apps de inicio',
    'tool:devmgmt': 'Abrir el Administrador de dispositivos', 'tool:power': 'Abrir Plan de energía', 'tool:gamemode': 'Abrir Modo de juego', 'tool:hags': 'Abrir Gráficos',
    'page:power': 'Abrir Modo de energía', 'page:battery': 'Abrir Energía y batería', 'page:wifi': 'Ver redes Wi-Fi', 'page:display': 'Abrir Pantalla avanzada',
    'page:camera-privacy': 'Abrir Privacidad de la cámara',
    'page:wu-drivers': 'Buscar drivers en Windows Update', 'page:joy': 'Probar el mando en Windows',
    'page:gpu-nvidia': 'Descargar el driver de NVIDIA', 'page:gpu-amd': 'Descargar el driver de AMD', 'page:gpu-intel': 'Descargar el driver de Intel',
    board: 'Drivers de tu placa', 'lat:30': 'Medir qué driver es', 'lat:30:otra': 'Medir otra vez', reboot: 'Reiniciar ahora',
    'recheck:camera': 'Buscar la cámara otra vez',
  };
  let sugLat = false, sugReboot = false, sugLatBtn = null, sugLatRecheck = false, sugCam = false, sugCamMsg = false;
  function sugAct(a, b) {
    const [k, v] = a.split(':');
    if (k === 'view') document.querySelector(`.nav[data-view="${v}"]`).click();
    else if (k === 'tool') send({ cmd: 'toolOpen', id: v });
    else if (k === 'page' || a === 'board') send({ cmd: 'sugOpen', key: v || a });
    else if (a === 'recheck:camera') { sugCam = true; busyBtn(b, true, 'Buscando…'); send({ cmd: 'suggest' }); }   // tras pulsar la tecla de la cámara: vuelve a mirar
    else if (k === 'lat') { sugLat = true; sugLatBtn = b; busyBtn(b, true, 'Pidiendo permiso a Windows…'); send({ cmd: 'latencyRun', seconds: +v }); }
  }
  function sugLatState(st) {
    if (!sugLat || !st) return;
    const box = $('sug-msg'); box.className = 'result';
    if (st.phase === 'measuring') { box.textContent = `Midiendo los drivers: ${st.done} de ${st.target} s. Usa el PC como siempre mientras tanto.`; if (sugLatBtn) busyBtn(sugLatBtn, true, 'Midiendo…'); }
    else if (st.phase === 'done') { sugLat = false; sugLatRecheck = true; box.textContent = 'Medido. Revisando otra vez…'; send({ cmd: 'suggest' }); }
    else if (st.phase === 'error') { sugLat = false; box.textContent = st.error || 'No se pudo medir.'; box.className = 'result bad'; send({ cmd: 'suggest' }); }
    else if (!st.active) { sugLat = false; box.textContent = ''; send({ cmd: 'suggest' }); }
  }
  function sugRebootState(s) {
    if (!sugReboot) return;
    const box = $('sug-msg'); box.className = 'result';
    if (s.on) {
      box.replaceChildren(el('span', null, 'El PC se reinicia en 20 segundos.'), ' ');
      const c = el('button', 'btn', 'Cancelar reinicio'); c.addEventListener('click', () => send({ cmd: 'rebootCancel' })); box.append(c);
    } else { sugReboot = false; box.textContent = 'Reinicio cancelado.'; }
  }
  // mientras revisa: anillo que gira y la lista de lo que se revisa, sin cifra (un «0» parecía una nota mala).
  // El resultado lo cambia (o pone «—» si la revisión sale parcial). No finge avance: no marca nada como hecho.
  const chkScanHtml = $('chk-scan') ? $('chk-scan').outerHTML : '';
  function chkLoading() {
    const s = $('chk-score'); s.innerHTML = '<i class="chk-dots"><i></i><i></i><i></i></i>'; s.dataset.loading = '1';
    const arc = $('chk-arc'), len = 2 * Math.PI * 52; arc.style.strokeDasharray = `${len}`; arc.style.strokeDashoffset = `${len}`;
    $('chk-gauge').className = 'chk-gauge'; $('chk-gauge').classList.add('scanning'); $('chk-gauge').setAttribute('aria-label', 'Revisando…');
    $('chk-head').textContent = 'Revisando…'; $('chk-counts').textContent = ''; $('chk-copy').disabled = true;
    if (chkScanHtml) $('sugs').innerHTML = chkScanHtml;
  }
  $('s-run').addEventListener('click', () => { busyBtn($('s-run'), true, 'Revisando…'); chkLoading(); send({ cmd: 'suggest' }); });
  // Un botón: arregla de una vez todo lo que Vigia sabe arreglar (con copia). Antes enseña la lista. Lo que necesita drivers,
  // tocar dispositivos o el arranque no entra: eso sigue con su botón para abrir la página de Windows.
  $('chk-fixall').addEventListener('click', async () => {
    const list = chkLast ? chkFixable(chkLast.items) : []; if (!list.length) return;
    const tr = (x) => window.vigiaI18n.t(x);
    const ok = await ask('Arreglar lo posible', `${tr('Vigia va a cambiar esto, con copia para deshacer en Copias:')}\n\n${list.map((i) => '• ' + tr(i.title)).join('\n')}`, 'Arreglar');
    if (!ok) return;
    busyBtn($('chk-fixall'), true, 'Arreglando…'); fixBox = 'sug-msg';
    send({ cmd: 'sugFix', fixes: list.map((i) => i.fix) });
  });
  function sugItem(i) {
      const li = el('li', `finding lv-${i.level}`); li.dataset.id = i.id;
      const body = el('div');
      // una frase por nodo: así cada una se traduce sola
      const sentences = (p, list) => { list.forEach((x, k) => { if (k) p.append(' '); p.append(el('span', null, x)); }); return p; };
      body.append(sentences(el('p'), i.why));
      if (i.do.length) { const todo = el('p', 'sug-do'); todo.append(el('b', null, 'Qué hacer'), ' '); body.append(sentences(todo, i.do)); }
      const foot = el('div', 'sug-foot');
      if (i.fix) {
        const b = el('button', 'btn primary', i.fixLabel || 'Arreglar');
        b.addEventListener('click', () => { busyBtn(b, true, 'Cambiando…'); fixBox = 'sug-msg'; send({ cmd: 'sugFix', fix: i.fix }); });
        foot.append(b);
      }
      (i.acts || []).filter((a) => ACT[a]).forEach((a, k) => {
        const b = el('button', !i.fix && !k ? 'btn primary' : 'btn', ACT[a]);
        if (a === 'reboot') bkArm(b, ACT[a], '¿Seguro? Reiniciar', () => { sugReboot = true; send({ cmd: 'rebootNow' }); });
        else b.addEventListener('click', () => sugAct(a, b));
        foot.append(b);
      });
      if (i.go && GO[i.go]) {
        const b = el('button', 'link', GO[i.go]);
        b.addEventListener('click', () => document.querySelector(`.nav[data-view="${i.go}"]`).click());
        foot.append(b);
      }
      if (i.facts.length) {
        const det = el('details'); det.append(el('summary', null, 'Lo medido'));
        const ul = el('ul'); i.facts.forEach((x) => ul.append(el('li', null, x))); det.append(ul); foot.append(det);
      }
      if (foot.childNodes.length) body.append(foot);
      li.append(el('span', 'dot'), el('strong', null, i.title), body);
      return li;
  }
  // Chequeo de PC: puntuación guía (100 − 20 por grave − 8 por arreglar − 2 por sugerencia), grupos y lo que está bien
  let chkLast = null, chkNotesOpen = false;
  // Avisos que ellos mismos dicen que no son un problema: se enseñan, pero no restan (si no, la salud nunca llega a 100 sin que
  // haya nada que arreglar). DNS es una preferencia; servicios: «el número no demuestra impacto»; deshabilitados: «no es una
  // avería»; driver estándar de Windows: funciona. El CRC histórico tampoco resta (filtro aparte).
  const CHK_FREE = new Set(['net-dns', 'startup-services', 'device-disabled', 'driver-standard']);
  // «Arreglar lo posible»: solo lo que tiene arreglo con copia y sin mirar la pantalla (como en Suggestions.FixAllowed).
  // Los discos (TRIM y la optimización semanal) nunca van en lote: solo con su botón propio.
  const chkFixable = (items) => items.filter((i) => i.fix && (i.fix === 'powermode' || /^tweak:[a-z0-9-]{1,60}$/.test(i.fix)));
  function chkScore(items) {
    const n = (lv) => items.filter((i) => i.level === lv && !i.unknown && !CHK_FREE.has(i.id) && !i.id.startsWith('disk-crc-')).length;
    return Math.max(0, 100 - 20 * n('bad') - 8 * n('warn') - 2 * n('info'));
  }
  function renderSug(r) {
    sugDone = true; chkLast = r;
    // tras medir los drivers, el resultado ya está en la lista: «Revisando otra vez…» no se queda colgado
    if (sugLatRecheck) { sugLatRecheck = false; sugLatBtn = null; $('sug-msg').textContent = ''; $('sug-msg').className = 'result'; }
    if (sugCamMsg && !sugCam) { sugCamMsg = false; $('sug-msg').textContent = ''; $('sug-msg').className = 'result'; }   // el aviso es solo de esa búsqueda
    if (sugCam) {
      sugCam = false; sugCamMsg = true; const still = r.items.some((i) => i.id === 'camera-missing');
      $('sug-msg').textContent = still ? 'Windows sigue sin ver la cámara.' : 'Windows ya ve la cámara.'; $('sug-msg').className = still ? 'result' : 'result ok';
    }
    busyBtn($('s-run'), false, 'Revisar de nuevo');
    const fix = r.items.filter((i) => i.level === 'warn' || i.level === 'bad');
    // avisos que no afectan (no restan salud): van plegados al final para que se vea lo que importa y el «Todo bien»
    const noEffect = (i) => i.level === 'info' && !i.unknown && (CHK_FREE.has(i.id) || i.id.startsWith('disk-crc-'));
    const info = r.items.filter((i) => i.level === 'info' && !noEffect(i));
    const notes = r.items.filter(noEffect);
    const good = r.items.filter((i) => i.level === 'ok');
    $('sug-count').hidden = !fix.length; $('sug-count').textContent = fix.length;
    const complete = !!r.coverage?.length && r.coverage.every((b) => b.state === 'ok') && !r.items.some((i) => i.unknown);
    const score = chkScore(r.items), bad = r.items.some((i) => i.level === 'bad');
    $('chk-score').textContent = complete && r.items.length ? score : '—'; delete $('chk-score').dataset.loading;
    $('chk-gauge').setAttribute('aria-label', complete && r.items.length ? `Puntuación: ${score} de 100` : 'Revisión parcial');
    const arc = $('chk-arc'), len = 2 * Math.PI * 52;
    arc.style.strokeDasharray = `${len}`; arc.style.strokeDashoffset = `${len * (1 - (complete && r.items.length ? score : 0) / 100)}`;
    $('chk-gauge').className = `chk-gauge ${bad || score < 50 ? 'lv-bad' : !complete || score < 80 ? 'lv-warn' : 'lv-ok'}`;
    $('chk-head').textContent = !complete ? 'Revisión parcial: faltan datos' : !r.items.length ? 'Nada que revisar ahora mismo.' : bad ? 'Hay algo importante que revisar'
      : score >= 90 ? 'Tu PC está muy bien' : score >= 70 ? 'Tu PC está bien, con cosas por mejorar' : 'Tu PC tiene varias cosas por arreglar';
    $('chk-counts').textContent = [
      fix.length === 1 ? '1 para arreglar' : `${fix.length} para arreglar`,
      info.length === 1 ? '1 sugerencia' : `${info.length} sugerencias`,
      good.length === 1 ? '1 cosa bien' : `${good.length} cosas bien`,
      ...(notes.length ? [notes.length === 1 ? '1 aviso sin efecto' : `${notes.length} avisos sin efecto`] : []),
    ].join(' · ') + (!complete ? ' · ' + 'No se pudieron completar todos los bloques.' : '');
    $('chk-copy').disabled = !r.items.length;
    const fixable = chkFixable(r.items);
    $('chk-fixall').hidden = !fixable.length; $('chk-fixall').disabled = !fixable.length;
    busyBtn($('chk-fixall'), false, `Arreglar lo posible (${fixable.length})`);
    if (!r.items.length && complete) { $('sugs').replaceChildren(el('p', 'empty', 'Nada que sugerir ahora mismo.')); return; }
    const group = (cls, title, list) => {
      const box = el('section', `chk-group ${cls}`);
      const h = el('h2', 'chk-h'); h.append(el('span', null, title), el('span', 'chk-n', String(list.length)));
      box.append(h);
      return box;
    };
    const out = [];
    if (fix.length) { const g = group('chk-fix', 'Para arreglar', fix); const ul = el('ul', 'findings sugs'); fix.forEach((i) => ul.append(sugItem(i))); g.append(ul); out.push(g); }
    if (info.length) { const g = group('chk-info', 'Sugerencias', info); const ul = el('ul', 'findings sugs'); info.forEach((i) => ul.append(sugItem(i))); g.append(ul); out.push(g); }
    if (good.length) {
      const g = group('chk-ok', 'Todo bien', good); const ul = el('ul', 'chk-oklist');
      good.forEach((i) => {
        const li = el('li', 'chk-okitem'); li.dataset.id = i.id;
        const sp = el('span'); i.why.forEach((x, k) => { if (k) sp.append(' '); sp.append(el('span', null, x)); });
        li.append(el('strong', null, i.title), sp);
        // lo bien con botón propio (p. ej. medir drivers a fondo) conserva sus botones
        if ((i.acts || []).some((a) => ACT[a])) { const f = el('div', 'sug-foot'); (i.acts || []).filter((a) => ACT[a]).forEach((a) => { const b = el('button', 'btn', ACT[a]); b.addEventListener('click', () => sugAct(a, b)); f.append(b); }); li.append(f); }
        ul.append(li);
      });
      g.append(ul); out.push(g);
    }
    if (notes.length) {
      const g = el('section', 'chk-group'), det = el('details'), sum = el('summary', 'chk-h');
      sum.append(el('span', null, 'Avisos sin efecto'), el('span', 'chk-n', String(notes.length)));
      det.open = chkNotesOpen; det.addEventListener('toggle', () => { chkNotesOpen = det.open; });
      const ul = el('ul', 'findings sugs'); notes.forEach((i) => ul.append(sugItem(i)));
      det.append(sum, el('p', 'chk-notes-sub', 'No restan salud y no hace falta hacer nada. Ábrelo si quieres ver el detalle.'), ul);
      g.classList.add('chk-notes'); g.append(det); out.push(g);
    }
    const coverage = r.coverage || [];
    const names = { net: 'Red', ram: 'Memoria RAM', disks: 'Salud de discos', 'disk-upkeep': 'Cuidado de discos', power: 'Plan de energía', rig: 'Equipo', battery: 'Batería', 'power-mode': 'Modo de energía', plan: 'Valores del plan', usage: 'Uso del equipo', 'input-lag': 'Pausas del sistema', dns: 'DNS guardado', startup: 'Inicio de Windows', passing: 'Comprobaciones finales' };
    const cov = el('details', 'sug-coverage'); cov.append(el('summary', null, 'Cobertura de la revisión'));
    coverage.forEach((b) => {
      const row = el('p');
      row.append(el('span', null, names[b.id] || 'Bloque'), ': ', el('span', null, b.state === 'ok' ? 'Completado' : b.state === 'error' ? 'no se pudo completar' : 'datos desconocidos'));
      cov.append(row);
    });
    $('sugs').replaceChildren(...out, cov);
  }
  // resumen en texto para pegar en un foro o mandarlo a quien te ayuda: solo lo que sale en pantalla
  $('chk-copy').addEventListener('click', async () => {
    const t = (s) => window.vigiaI18n.t(s);
    const scoreText = $('chk-score').dataset.loading ? '—' : $('chk-score').textContent;
    const lines = [`Vigia · ${$('view-sug').querySelector('h1').textContent}: ${scoreText === '—' ? scoreText : scoreText + '/100'} · ${$('chk-head').textContent}`, $('chk-counts').textContent];
    for (const p of document.querySelectorAll('#sugs .sug-coverage p')) lines.push(p.textContent);
    for (const g of document.querySelectorAll('#sugs .chk-group')) {
      lines.push('', g.querySelector('.chk-h span').textContent);
      for (const li of g.querySelectorAll('li')) {
        const what = li.classList.contains('finding') ? li.querySelector('div > p') : li.querySelector(':scope > span');
        lines.push(`- ${li.querySelector('strong')?.textContent || ''} — ${what?.textContent || ''}`);
        // «Lo medido» también: con eso quien ayuda ve qué leyó Vigia (p. ej. por qué dice que el modo juego está apagado)
        for (const f of li.querySelectorAll('.sug-foot details li')) lines.push(`    · ${f.textContent}`);
      }
    }
    try { await navigator.clipboard.writeText(lines.join('\r\n')); $('sug-msg').className = 'result ok'; $('sug-msg').textContent = t('Resumen copiado. Pégalo donde quieras.'); }
    catch { $('sug-msg').className = 'result bad'; $('sug-msg').textContent = t('No se pudo copiar el resumen.'); }
  });
  let sugKeepT = 0;
  // «Tu PC para jugar» en Juegos: lo mismo que mide Sugerencias (todo, no solo lo que falta) y con el mismo arreglo
  let fixBox = 'sug-msg';
  // «Tus juegos»: dos opciones de Windows por juego; se manda el id del juego, nunca una ruta
  function renderLibrary(lib) {
    const ul = $('gl-list'); if (!ul || !lib) return;
    const games = lib.games || [];
    $('gl-sum').textContent = games.length ? plural(games.length, 'juego', 'juegos') : '';
    if (!games.length) { ul.replaceChildren(el('li', 'empty', 'No encontré juegos instalados. Puedes agregar uno con «Agregar juego».')); return; }
    ul.replaceChildren(...games.map((g) => {
      const li = el('li', 'row gl-row');
      let ico;
      if (g.icon) { ico = el('img', 'gl-ico'); ico.src = g.icon; ico.alt = ''; }
      else ico = el('span', 'gl-ico gl-ini', (g.name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase());
      const body = el('div');
      body.append(el('strong', null, g.name), el('p', 'src', g.store));
      const opts = el('div', 'gl-opts');
      const opt = (what, label, on, tip) => {
        const l = el('label', 'gl-opt'); l.title = tip; const c = el('input'); c.type = 'checkbox'; c.checked = on;
        c.addEventListener('change', () => { opts.querySelectorAll('input').forEach((x) => { x.disabled = true; }); send({ cmd: 'gameSet', id: g.id, what, on: c.checked }); });
        l.append(c, el('span', null, label)); return l;
      };
      if (lib.multiGpu) opts.append(opt('gpu', 'Gráfica potente', g.gpu, 'Gráfica potente: el juego usa la tarjeta dedicada y no la integrada del procesador.'));
      opts.append(opt('fso', 'Pantalla completa clásica', g.fso, 'Pantalla completa clásica: quita la optimización de pantalla completa de Windows. En algunos juegos baja el retraso; en otros no cambia nada.'));
      // prioridad alta: Windows la pone al abrir el juego (necesita administrador); quitarla = volver a prioridad normal
      const pr = el('label', 'gl-opt'); const pc = el('input'); pc.type = 'checkbox'; pc.checked = !!g.cpu;
      if (g.cpuNo && !g.cpu) { pc.disabled = true; pr.title = g.cpuNo; pr.classList.add('gl-off'); }
      else pr.title = 'Prioridad alta: Windows le da más procesador al juego mientras está abierto. Lo demás (Discord, el navegador, la música) puede ir un poco más lento. Desmarcar lo devuelve a prioridad normal.';
      pc.addEventListener('change', async () => {
        const on = pc.checked;
        if (on && !(await ask('Prioridad alta', `${g.name}: ${window.vigiaI18n.t('Windows le dará más procesador mientras el juego esté abierto. Lo que tengas detrás (Discord, el navegador, la música) puede ir un poco más lento. Se nota la próxima vez que lo abras y se quita desmarcando.')}`, 'Activar'))) { pc.checked = false; return; }
        opts.querySelectorAll('input').forEach((x) => { x.disabled = true; }); send({ cmd: 'gamePrio', id: g.id, on });
      });
      pr.append(pc, el('span', null, 'Prioridad alta')); opts.append(pr);
      const link = (label, cmd) => { const b = el('button', 'btn ghost gl-link', label); b.type = 'button'; b.addEventListener('click', () => send({ cmd, id: g.id })); return b; };
      opts.append(link('Abrir carpeta', 'gameFolder'));
      if (g.manual) opts.append(link('Quitar', 'gameRemove'));
      li.append(ico, body, opts);
      return li;
    }));
  }
  function renderRig(list) {
    const ul = $('gm-rig'); if (!ul || !list) return;
    const warn = list.filter((c) => c.level === 'warn').length;
    $('gm-rig-sum').textContent = warn ? `${plural(warn, 'cosa por aprovechar', 'cosas por aprovechar')}` : 'Todo aprovechado';
    $('gm-rig-sum').hidden = !warn;
    $('gm-rig-sum').className = `pill ${warn ? 'lv-warn' : 'lv-ok'}`;
    if (!list.length) { ul.replaceChildren(el('li', 'empty', 'Nada que sugerir ahora mismo.')); return; }
    ul.replaceChildren(...list.map((c) => {
      const li = el('li', `finding lv-${c.level}`);
      const body = el('div'); body.append(el('p', null, c.detail));
      if (c.how) body.append(el('p', 'src', c.how));
      if (c.fix) {
        const btn = el('button', 'btn primary', c.fixLabel || 'Arreglar');
        btn.addEventListener('click', () => { busyBtn(btn, true, 'Cambiando…'); fixBox = 'gm-rig-msg'; send({ cmd: 'sugFix', fix: c.fix, from: 'games' }); });
        const acts = el('div', 'sec-acts'); acts.append(btn); body.append(acts);
      }
      li.append(el('span', 'dot'), el('strong', null, c.title), body);
      return li;
    }));
  }
  // ---------- NVIDIA: ajustes 3D globales del driver ----------
  let nvRows = [];
  const nvPick = () => [...document.querySelectorAll('#nv-list select')];
  function nvDirty() {
    const n = nvPick().filter((s) => s.value !== s.dataset.cur).length;
    $('nv-apply').disabled = !n;
    $('nv-apply').textContent = !n ? 'Aplicar cambios' : n === 1 ? 'Aplicar 1 cambio' : `Aplicar ${n} cambios`;
    nvPick().forEach((s) => s.closest('li').classList.toggle('nv-changed', s.value !== s.dataset.cur));
  }
  function renderNv(s) {
    const box = $('nv-box'); if (!box) return;
    box.hidden = !s || !s.nvidia;
    if (box.hidden) return;
    $('nv-gpu').textContent = s.driver ? `${s.gpu || 'NVIDIA'} · driver ${s.driver}` : (s.gpu || 'NVIDIA');
    $('nv-gpu').setAttribute('translate', 'no');
    const ul = $('nv-list');
    if (s.error) { ul.replaceChildren(el('li', 'empty', `No se pudieron leer los ajustes del driver: ${s.error}`)); nvRows = []; nvDirty(); return; }
    nvRows = s.rows || [];
    const custom = nvRows.filter((r) => r.custom).length;
    $('nv-sum').hidden = !custom; $('nv-sum').className = 'nv-sum'; $('nv-sum').textContent = custom === 1 ? '1 cambiado de fábrica' : `${custom} cambiados de fábrica`;
    ul.replaceChildren(...nvRows.map((r) => {
      const li = el('li', 'row nv-row');
      const body = el('div'), desc = el('p', 'nv-desc', r.detail); desc.title = r.detail; body.append(el('strong', null, r.title), desc);
      const sel = el('select', 'st-select'); sel.setAttribute('aria-label', r.title); sel.dataset.key = r.key;
      sel.dataset.cur = r.value == null ? '' : String(r.value);
      if (r.value == null) sel.append(new Option('De fábrica', ''));
      r.choices.forEach((c) => sel.append(new Option(c.label, String(c.value))));
      sel.value = sel.dataset.cur;
      sel.addEventListener('change', nvDirty);
      li.append(el('span'), body, sel);
      return li;
    }));
    nvDirty();
  }
  $('nv-play').addEventListener('click', () => {
    nvPick().forEach((s) => { const r = nvRows.find((x) => x.key === s.dataset.key); if (r && r.play != null) s.value = String(r.play); });
    nvDirty();
    const n = nvPick().filter((s) => s.value !== s.dataset.cur).length;
    $('nv-msg').className = 'result'; $('nv-msg').textContent = n ? 'Marcados. Revisa y pulsa Aplicar: hasta entonces no cambia nada.' : 'Ya tienes los de jugar.';
  });
  $('nv-apply').addEventListener('click', () => {
    const set = {}; nvPick().forEach((s) => { if (s.value !== s.dataset.cur) set[s.dataset.key] = s.value === '' ? null : Number(s.value); });
    if (!Object.keys(set).length) return;
    busyBtn($('nv-apply'), true, 'Aplicando…'); send({ cmd: 'nvApply', set, title: 'custom' });
  });
  $('nv-factory').addEventListener('click', async () => {
    const custom = nvRows.filter((r) => r.custom);
    if (!custom.length) { $('nv-msg').className = 'result ok'; $('nv-msg').textContent = 'Ya está todo de fábrica.'; return; }
    if (!(await ask('Todo de fábrica', custom.length === 1 ? 'Vuelve 1 ajuste a como lo trae el driver de NVIDIA. Vigia guarda antes cómo está, por si quieres volver.' : `Vuelven ${custom.length} ajustes a como los trae el driver de NVIDIA. Vigia guarda antes cómo están, por si quieres volver.`, 'Volver a fábrica'))) return;
    const set = {}; custom.forEach((r) => { set[r.key] = null; });
    busyBtn($('nv-factory'), true, 'Volviendo…'); send({ cmd: 'nvApply', set, title: 'factory' });
  });
  $('nv-driver').addEventListener('click', () => send({ cmd: 'sugOpen', key: 'gpu-nvidia' }));
  function nvDone(r) {
    busyBtn($('nv-apply'), false, 'Aplicar cambios'); busyBtn($('nv-factory'), false, 'Todo de fábrica');
    $('nv-msg').className = `result ${r.ok ? 'ok' : 'bad'}`; $('nv-msg').textContent = r.message;
  }

  function sugDone_(r) {
    const box = $(fixBox); box.replaceChildren(el('span', null, r.message)); box.className = `result ${r.ok ? 'ok' : 'bad'}`;
    clearInterval(sugKeepT);
    if (r.pending) {
      let n = 15; const b = el('button', 'btn primary', `Se ve bien (${n})`);
      b.addEventListener('click', () => { clearInterval(sugKeepT); send({ cmd: 'rigKeep' }); });
      box.append(' ', b);
      sugKeepT = setInterval(() => { n -= 1; b.textContent = `Se ve bien (${n})`; if (n <= 0) clearInterval(sugKeepT); }, 1000);
    }
  }
  function sugAuto() { if (!sugDone && document.visibilityState === 'visible') send({ cmd: 'suggest', auto: true }); }
  setTimeout(sugAuto, 20000);
  document.addEventListener('visibilitychange', () => setTimeout(sugAuto, 3000));

  // ---------- memoria ----------
  const GBf = (v) => `${(v ?? 0).toLocaleString(window.vigiaI18n.locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  function renderMem(m) {
    const t = m.totalGb || 1;
    const procs = Math.max(0, m.usedGb - m.modifiedGb);
    const w = (v) => `${Math.max(0, (v / t) * 100)}%`;
    const map = document.querySelector('.memmap');
    map.querySelector('.m-used').style.width = w(procs);
    map.querySelector('.m-mod').style.width = w(m.modifiedGb);
    map.querySelector('.m-stby').style.width = w(m.standbyGb);
    const sw = (c) => { const i = el('i'); i.style.background = c; return i; };
    const dt = (c, label) => { const d = el('dt'); if (c) d.append(sw(c)); d.append(label); return d; };
    const item = (c, label, value) => { const d = el('div'); d.append(dt(c, label), el('dd', null, value)); return d; };
    $('memstats').replaceChildren(
      item('var(--violet)', 'En uso', `${GBf(m.usedGb)} de ${GBf(m.totalGb)} · ${m.loadPct} %`),
      item('oklch(0.48 0.04 245)', 'Caché en espera', `${GBf(m.standbyGb)} · ${GBf(m.standbyLowGb)} de baja prioridad`),
      item('var(--amber)', 'Modificada', GBf(m.modifiedGb)),
      item(null, 'Libre sin caché', GBf(m.freeGb)),
    );
  }
  function memOpts() {
    const v = {};
    document.querySelectorAll('#view-mem [data-opt]').forEach((c) => { v[c.dataset.opt] = c.checked; });
    // «toda la caché» manda sobre la de baja prioridad; el resto viaja tal cual
    return { workingSets: !!v.workingSets, fileCache: !!v.fileCache, modified: !!v.modified, combine: !!v.combine,
      standby: !!(v.standby || v.standbyAll), standbyLowOnly: !v.standbyAll };
  }
  $('m-free').addEventListener('click', () => {
    busyBtn($('m-free'), true, 'Liberando…');
    send({ cmd: 'memFree', opts: memOpts() });
  });
  let cfg = null;
  function saveCfg() {
    if (!cfg) return;
    cfg.memAuto = $('m-auto').checked;
    cfg.memAutoThreshold = Number($('m-thr').value) || 85;
    cfg.memAutoIntervalMin = Number($('m-int').value) || 5;
    cfg.timerRes = $('m-timer').checked;
    send({ cmd: 'settingsSet', cfg });
  }
  function renderTimer(t) {
    const n = $('m-timer-now');
    if (!t || !cfg || !cfg.timerRes) { n.textContent = ''; return; }
    if (t.battery) n.textContent = 'Ahora: apagado, el equipo va con batería.';
    else if (typeof t.nowMs === 'number') n.textContent = `Ahora Windows va a ${t.nowMs.toFixed(2).replace('.', ',')} ms.`;
    else n.textContent = '';
  }
  ['m-auto', 'm-thr', 'm-int', 'm-timer'].forEach((id) => $(id).addEventListener('change', saveCfg));
  function renderFreed(r) {
    const mbs = (mb) => (mb >= 1024 ? GBf(mb / 1024) : `${num(Math.round(mb))} MB`);
    const failed = r.steps.filter((s) => !s.ok);
    const head = r.auto ? 'Liberación automática: ' : '';
    let txt = (r.cacheDroppedMb ?? 0) < 1 && (r.freeGainedMb ?? 0) < 1
      ? `${head}No había caché que soltar.`
      : `${head}Caché soltada ${mbs(r.cacheDroppedMb ?? 0)}. Libre sin caché ${GBf(r.before.freeGb)} → ${GBf(r.after.freeGb)}. Disponible para programas ${GBf(r.before.availGb)} → ${GBf(r.after.availGb)}.`;
    if ((r.modifiedWrittenMb ?? 0) >= 1) txt += ` Escritas al disco ${mbs(r.modifiedWrittenMb)} de páginas modificadas.`;
    if (r.deep) txt += ' Usaste opciones avanzadas: los programas pueden ir lentos un rato mientras Windows vuelve a leer del disco.';
    if (failed.length) txt += ` No se pudo: ${failed.map((s) => `${s.name.toLowerCase()} (${s.error})`).join('; ')}.`;
    const skipped = r.steps.filter((s) => s.ok && s.error);
    if (skipped.length) txt += ` ${skipped.map((s) => `${s.name}: ${s.error}`).join('; ')}.`;
    $('m-result').textContent = txt;
    $('m-result').classList.toggle('bad', failed.length === r.steps.length);
    busyBtn($('m-free'), false, 'Liberar ahora');
  }

  // ---------- ajustes ----------
  const STATE = { applied: 'Aplicado', partial: 'A medias', off: 'Sin aplicar', na: 'No aplica aquí' };
  let tweaks = [], twBusy = false, twAsking = false;
  const twBlockedGroups = new Set(['Red', 'BIOS', 'Seguridad', 'Personalizar', 'Servicios', 'Actualizaciones']);
  const twExclusivePairs = [['taskbar-left', 'taskbar-center'], ['taskbar-icons', 'taskbar-nogroup'], ['taskbar-translucent', 'transparency-off'], ['taskbar-translucent', 'accent-taskbar']];
  function twLock(on) {
    twBusy = on;
    document.querySelectorAll(['#tw-groups input', '#tw-groups button[data-select-tweak]', '#tw-groups button[data-personalize-tweak]'].join(',')).forEach(c => {
      c.disabled = on || c.dataset.baseDisabled === 'true';
    });
    twButtons(); $('tw-all').disabled = on || !twAll().length;
  }
  function twNoBackup() {
    const p = $('tw-result'); p.replaceChildren(el('span', null, 'Sin respaldo verificable del valor original. Vigia conserva el estado leído.'));
    const b = el('button', 'btn btn-sm', 'Abrir Copias'); b.dataset.openBackups = '';
    b.addEventListener('click', () => document.querySelector('.nav[data-view="backups"]').click()); p.append(' ', b);
  }
  async function twRun(ids, revert = false, safeBatch = false, confirmed = false) {
    if (twBusy || twAsking || !ids.length) return;
    const chosen = tweaks.filter(t => ids.includes(t.id));
    const eligible = chosen.filter(t => revert ? t.hasBackup : !t.blocked && !['applied', 'na'].includes(t.state));
    if (!eligible.length) { if (revert) twNoBackup(); return; }
    const warn = revert || confirmed ? [] : eligible.filter(t => t.ask);
    if (warn.length) {
      twAsking = true;
      const tr = s => window.vigiaI18n.t(s);
      const yes = await ask('Antes de aplicar', warn.map(t => `${tr(t.title)}: ${tr(t.ask)}`).join('\n\n'), 'Aplicar');
      twAsking = false; if (!yes) return;
    }
    twLock(true); $('tw-result').textContent = 'Esperando respuesta de Vigia…';
    send({ cmd: revert ? 'tweaksRevert' : 'tweaksApply', ids: eligible.map(t => t.id), ...(safeBatch ? { safeBatch: true } : {}) });
  }
  function renderTweaksProgress(p) {
    if (!twBusy || !Number.isInteger(p.completed) || !Number.isInteger(p.total) || p.total < 1 || p.completed < 0 || p.completed > p.total) return;
    const box = $('tw-progress'); box.hidden = false; box.setAttribute('aria-busy', 'true');
    const label = p.phase === 'revert' ? 'Deshaciendo…' : 'Aplicando…';
    const title = tweaks.find(t => t.id === p.id)?.title;
    box.textContent = `${label} ${p.completed} de ${p.total} revisados.${title ? ' ' + window.vigiaI18n.t(title) : ''}`;
  }
  const twSel = () => [...document.querySelectorAll('#tw-groups button[data-select-tweak][aria-pressed="true"]')].map((c) => c.dataset.selectTweak);
  function twButtons() {
    const ids = new Set(twSel());
    const sel = tweaks.filter((t) => ids.has(t.id));
    $('tw-apply').disabled = twBusy || !sel.some((t) => !t.blocked && t.state !== 'applied' && t.state !== 'na');
    $('tw-revert').disabled = twBusy || !sel.some((t) => t.hasBackup);
    $('tw-apply').textContent = sel.length ? `Aplicar (${sel.length})` : 'Aplicar';
  }
  function renderTweaks(p) {
    tweaks = p.items;
    twLaptop = !!p.laptop;
    const keep = new Set(twSel());
    const groups = [...new Set(tweaks.map((t) => t.group))];
    $('tw-groups').replaceChildren(...groups.map((g) => {
      const sec = el('section', 'tw-group');
      sec.append(el('h2', null, g));
      const ul = el('ul', 'rows');
      tweaks.filter((t) => t.group === g).forEach((t) => {
        const li = el('li', `row${t.blocked ? ' off-limits' : ''}`);
        const cb = el('input'); cb.type = 'checkbox'; cb.checked = t.state === 'applied';
        cb.dataset.baseDisabled = String((!!t.blocked || t.state === 'na') && !t.hasBackup);
        cb.disabled = twBusy || cb.dataset.baseDisabled === 'true';
        cb.setAttribute('aria-label', t.title);
        cb.addEventListener('change', () => {
          cb.checked = t.state === 'applied'; // el estado solo cambia al releer Windows
          if (twBusy || twAsking) return;
          if (t.state === 'applied' && !t.hasBackup) { twNoBackup(); return; }
          twRun([t.id], t.state === 'applied');
        });
        // elegir para aplicar varios juntos: botón redondo pequeño (＋ / ✓), el texto va en la etiqueta accesible y el globo
        const pick = el('button', 'tw-pick'); pick.type = 'button';
        // dos dibujos fijos (＋ sin elegir, ✓ elegido); el CSS enseña uno según aria-pressed
        pick.innerHTML = '<svg class="tw-pick-add" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg><svg class="tw-pick-on" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.3 5 9 9.8 3.3"/></svg>';
        pick.dataset.selectTweak = t.id; pick.setAttribute('aria-pressed', String(keep.has(t.id)));
        pick.title = window.vigiaI18n.t('Elegir para aplicar con otros'); pick.setAttribute('aria-label', pick.title);
        pick.dataset.baseDisabled = cb.dataset.baseDisabled;
        pick.disabled = cb.disabled;
        pick.addEventListener('click', () => {
          const on = pick.getAttribute('aria-pressed') !== 'true';
          // Dos destinos de la misma preferencia: elegir uno quita el opuesto (también para Deshacer).
          const pair = twExclusivePairs.find(ids => ids.includes(t.id));
          if (on && pair) {
            document.querySelectorAll('#tw-groups button[data-select-tweak]').forEach((b) => {
              if (b !== pick && pair.includes(b.dataset.selectTweak)) {
                b.setAttribute('aria-pressed', 'false');
              }
            });
          }
          pick.setAttribute('aria-pressed', String(on)); twButtons();
        });
        const id = `tw-${t.id}`; cb.id = id;
        const body = el('div'); body.id = `${id}-text`; cb.setAttribute('aria-describedby', body.id);
        pick.setAttribute('aria-describedby', body.id);
        body.append(el('strong', null, t.title), el('p', null, t.detail));
        if (t.note) body.append(el('p', 'src tw-note', t.note));   // dato leído de este equipo (edición de Windows, GPUs, SMB1)
        if (t.ask) body.append(el('p', 'src tw-ask', `Lo que cambia: ${t.ask}`));   // la consecuencia, a la vista antes de marcarlo
        const src = el('p', 'src');
        if (t.risk === 'medio' && t.ask) {
          // Evitar la etiqueta ámbar repetida; conservar el riesgo en un control nativo accesible.
          const risk = el('details', 'src tw-risk');
          risk.append(el('summary', null, 'Antes de aplicar'), el('span', 'risk-medio', `riesgo ${t.risk}`));
          body.append(risk);
        } else if (t.risk !== 'bajo') src.append(el('span', `risk-${t.risk}`, `riesgo ${t.risk}`));
        // estado de la revisión: solo «recomendado» se muestra (lo experimental sigue fuera de «Aplicar todo»)
        if (STATUS[t.status]) { if (src.childNodes.length) src.append(' · '); src.append(el('span', `st-${t.status}`, STATUS[t.status])); }
        if (t.source) {
          if (src.childNodes.length) src.append(' · ');
          const a = el('a', 'tw-src', 'Fuente oficial'); a.href = '#';
          a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); send({ cmd: 'openSource', id: t.id }); });
          src.append(a);
        }
        if (t.reboot) { if (src.childNodes.length) src.append(' · '); src.append(el('span', null, 'pide reiniciar')); }
        if (src.childNodes.length) body.append(src);
        if (t.blocked) {
          const why = el('details', 'src tw-blocked');
          why.append(el('summary', null, 'Por qué no se cambia'), el('p', null, t.blocked));
          body.append(why);
        }
        if (t.state === 'applied' && !t.hasBackup) body.append(el('p', 'src tw-backup-note', 'Sin respaldo de Vigia. Abre Copias para revisar tus opciones.'));
        const side = el('div', 'tw-side');
        const top = el('div', 'tw-top');
        top.append(el('span', `state ${t.state}`, t.own ? 'Ya lo tenías' : STATE[t.state] || t.state), pick);
        side.append(top);
        if (t.group === 'Personalizar') {
          const b = el('button', 'btn btn-sm', t.state === 'applied' ? t.hasBackup ? 'Deshacer' : 'Abrir Copias' : 'Aplicar');
          b.dataset.personalizeTweak = t.id; b.dataset.baseDisabled = cb.dataset.baseDisabled; b.disabled = cb.disabled;
          b.addEventListener('click', () => t.state === 'applied' && !t.hasBackup ? twNoBackup() : twRun([t.id], t.state === 'applied'));
          side.append(b);
        }
        li.append(cb, body, side);
        ul.append(li);
      });
      sec.append(ul);
      return sec;
    }));
    const applied = tweaks.filter((t) => t.state === 'applied').length;
    const rp = p.restorePoints < 0 ? 'no se pudo leer los puntos de restauración' : plural(p.restorePoints, 'punto de restauración', 'puntos de restauración');
    $('tw-sub').textContent = `${applied} de ${tweaks.length} ya están aplicados en este PC.`;
    twButtons(); twAllCard();
  }
  const STATUS = { recommended: 'recomendado' };   // solo se marca lo recomendado; lo experimental no lleva etiqueta
  // «Aplicar todo»: los recomendados y opcionales de riesgo bajo que faltan; nunca lo experimental.
  // Fuera la impresión (rompe imprimir), la hibernación (decide cada uno) y, en laptop, lo que gasta batería.
  let twLaptop = false;
  // los que traen «ask» (privacidad con consecuencias) nunca entran solos: se eligen uno por uno y se confirman
  // «La mejor configuración» suma además estos de aspecto (p. ej. la barra con solo iconos): cambian cómo se ve Windows, así que el
  // botón enseña antes la lista completa de lo que cambia y pide confirmar. Misma lista que Tweaks.BestVisible en C#.
  const twBest = new Set(['taskbar-icons', 'taskbar-translucent', 'start-recs-off', 'file-extensions', 'search-icon']);
  const twEasy = (t) => t.batchEligible !== false && !t.reboot && t.risk === 'bajo' && (t.status === 'recommended' || t.status === 'optional')
    && (twBest.has(t.id) || !twBlockedGroups.has(t.group) && !t.ask);
  const twAll = () => tweaks.filter((t) => twEasy(t) && !t.blocked && t.state !== 'applied' && t.state !== 'na'
    && !['print-off', 'boot-info', 'hags', 'hibernate-off', 'wer-off', 'update-control', 'transparency-off'].includes(t.id));
  function twAllCard() {
    const n = twAll().length;
    // lo experimental o de riesgo no entra en «Aplicar todo»: si queda, se dice dónde está
    const rest = tweaks.filter((t) => !twEasy(t) && !t.blocked && t.state !== 'applied' && t.state !== 'na').length;
    $('tw-all-t').textContent = n ? 'La mejor configuración de Vigia' : rest ? 'Ya tienes la mejor configuración' : 'Todo aplicado';
    $('tw-all-p').textContent = n ? (n === 1 ? '1 cambio por aplicar: rendimiento, fluidez y una barra translúcida con solo iconos. Antes te enseña la lista; todo con copia para deshacer.' : `${n} cambios por aplicar: rendimiento, fluidez y una barra translúcida con solo iconos. Antes te enseña la lista; todo con copia para deshacer.`)
      : rest === 1 ? 'Queda 1 que depende de lo que uses. Está en «Elegir uno por uno».'
      : rest ? `Quedan ${rest} que dependen de lo que uses. Están en «Elegir uno por uno».` : '';
    $('tw-all').disabled = twBusy || !n; $('tw-all').hidden = !n;
  }
  // Aplicar/Deshacer de arriba solo cuando se eligen uno por uno
  const twOne = document.querySelector('.tw-one'), twAct = $('tw-apply').parentElement;
  twAct.hidden = true; twOne.addEventListener('toggle', () => { twAct.hidden = !twOne.open; });
  // Un botón: lista de todo lo que va a cambiar (con «Lo que cambia» de los de aspecto) y un solo «Aplicar».
  $('tw-all').addEventListener('click', async () => {
    if (twBusy || twAsking) return;
    const list = twAll(); if (!list.length) return;
    const tr = s => window.vigiaI18n.t(s);
    const lines = list.map(t => `• ${tr(t.title)}${t.ask ? ' — ' + tr(t.ask) : ''}`);
    twAsking = true;
    const yes = await ask('La mejor configuración', `${tr('Esto es lo que va a cambiar. Vigia guarda una copia antes y cada cosa se deshace en Copias o con su casilla.')}\n\n${lines.join('\n')}`, 'Aplicar todo');
    twAsking = false; if (!yes) return;
    twRun(list.map(t => t.id), false, true, true);
  });
  $('tw-apply').addEventListener('click', () => twRun(twSel()));
  $('tw-revert').addEventListener('click', () => twRun(twSel(), true));
  function renderTweaksDone(b) {
    twLock(false); $('tw-progress').hidden = true; $('tw-progress').setAttribute('aria-busy', 'false');
    busyBtn($('tw-apply'), false, 'Aplicar'); busyBtn($('tw-revert'), false, 'Deshacer'); busyBtn($('tw-all'), false, 'Aplicar la mejor configuración');
    const ok = b.results.filter((r) => r.ok).length, bad = b.results.filter((r) => !r.ok);
    let txt = `${plural(ok, 'cambio hecho', 'cambios hechos')}`;
    if (bad.length) txt += `; ${bad.length} con problemas: ${bad.map((r) => `${(tweaks.find((t) => t.id === r.id) || {}).title || r.id} (${r.error})`).join('; ')}`;
    if (b.restorePoint) txt += `. ${b.restorePoint}`;
    if (b.needsReboot) txt += ' Algunos cambios se notan después de reiniciar.';
    $('tw-result').textContent = txt.endsWith('.') ? txt : `${txt}.`;
    $('tw-result').classList.toggle('bad', ok === 0 && bad.length > 0);
    document.querySelectorAll('#tw-groups button[data-select-tweak]').forEach((c) => c.setAttribute('aria-pressed', 'false'));
    twButtons();
  }

  // ---------- Red › Protege tu red: ajustes del catálogo, uno por uno, con confirmación y copia ----------
  const NET_TW = ['llmnr-off', 'netbios-off', 'wpad-off', 'smb1-off', 'p2p-updates-off'];
  let netTwBusy = null, netTwMsg = null;   // netTwMsg: { id, ok, text } — el resultado sale en la fila del ajuste
  function renderNetTw() {
    const ul = $('net-tw-list'); if (!ul) return;
    const list = NET_TW.map((id) => tweaks.find((t) => t.id === id)).filter(Boolean);
    if (!list.length) return;
    ul.replaceChildren(...list.map((t) => {
      const on = t.state === 'applied', na = t.state === 'na';
      const li = el('li', `net-tw-item${on ? ' is-on' : ''}`), main = el('div', 'net-tw-main'), side = el('div', 'net-tw-side');
      const dp = el('p', 'net-tw-short', t.detail); dp.title = t.note ? `${t.detail} ${t.note}` : t.detail;
      main.append(el('strong', null, t.title), dp);
      if (t.reboot && !na && !on) main.append(el('p', 'net-tw-why', 'Se nota al reconectar la red o reiniciar.'));
      if (netTwMsg && netTwMsg.id === t.id) main.append(el('p', `net-tw-msg ${netTwMsg.ok ? 'ok' : 'bad'}`, netTwMsg.text));
      side.append(el('span', `net-tw-state${on ? ' on' : ''}`, na ? 'No aplica' : on ? 'Activado' : 'Sin activar'));
      if (t.blocked) main.append(el('p', 'net-tw-why', t.blocked));
      else if (on && t.hasBackup) {
        const b = el('button', 'btn btn-sm', 'Deshacer'); b.dataset.tw = t.id;
        b.addEventListener('click', () => { netTwBusy = t.id; busyBtn(b, true, 'Deshaciendo…'); send({ cmd: 'tweaksRevert', ids: [t.id] }); });
        side.append(b);
      } else if (on) main.append(el('p', 'net-tw-why', 'Ya lo tenías así.'));
      else if (!na) {
        const b = el('button', 'btn btn-sm primary', 'Activar'); b.dataset.tw = t.id;
        b.addEventListener('click', async () => {
          if (!await ask(t.title, t.ask || t.detail, 'Activar')) return;
          netTwBusy = t.id; busyBtn(b, true, 'Activando…'); send({ cmd: 'tweaksApply', ids: [t.id] });
        });
        side.append(b);
      }
      li.append(main, side);
      return li;
    }));
  }
  function netTwDone(b) {
    if (!netTwBusy) return;
    const r = b.results.find((x) => x.id === netTwBusy) || b.results[0];
    const id = netTwBusy; netTwBusy = null;
    if (!r) return;
    netTwMsg = { id, ok: r.ok, text: r.ok ? (b.needsReboot ? 'Listo. Se nota al reconectar la red o reiniciar. Se deshace aquí o en Copias.' : 'Listo. Se deshace aquí o en Copias.') : `No se pudo: ${r.error}` };
    renderNetTw();   // también si no se pudo (o cancelaste el permiso): el botón vuelve a estar listo
  }

  // ---------- planes de energía (Ajustes) ----------
  // Solo elige cuál usa Windows; no crea ni borra planes. Copia de cuál se usaba en Copias.
  const PP_KNOWN = {
    '381b4222-f694-41f0-9685-ff5bb260df2e': 'El que trae Windows: el procesador sube cuando hace falta y baja en reposo. Para casi todo, este va bien.',
    '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': 'El procesador baja menos de velocidad en reposo. Gasta más y calienta más, sobre todo en un portátil.',
    'a1841308-3541-4fab-bc81-f71556f20b4a': 'Ahorra energía: el procesador va más lento. Útil con poca batería.',
    'e9a42b02-d5df-448d-aa00-03f14749eb61': 'Pensado para estaciones de trabajo: no deja que nada baje de velocidad. Es el que más gasta.',
    '961cc777-2547-4f9d-8174-7d86181b8a7a': 'Ahorra al máximo. El procesador va más lento.',
  };
  let ppBusy = null, ppMsg = null;
  function renderPlans(p) {
    const box = $('pp-box'), ul = $('pp-list'); if (!box || !ul) return;
    box.hidden = !p.plans.length;
    ul.replaceChildren(...p.plans.map((pl) => {
      const li = el('li', `net-tw-item${pl.active ? ' is-on' : ''}`), main = el('div', 'net-tw-main'), side = el('div', 'net-tw-side');
      main.append(el('strong', null, pl.name));
      if (PP_KNOWN[pl.id]) main.append(el('p', null, PP_KNOWN[pl.id]));
      if (ppMsg && ppMsg.id === pl.id && pl.active) main.append(el('p', `net-tw-msg ${ppMsg.ok ? 'ok' : 'bad'}`, ppMsg.text));
      if (pl.active) side.append(el('span', 'net-tw-state on', 'En uso'));   // en los demás, el botón ya lo dice
      if (!pl.active && p.blocked) main.append(el('p', 'net-tw-why', p.blocked));
      else if (!pl.active) {
        const b = el('button', 'btn btn-sm', 'Usar este'); b.dataset.plan = pl.id;
        b.addEventListener('click', () => { ppBusy = pl.id; ppMsg = null; busyBtn(b, true, 'Cambiando…'); send({ cmd: 'planUse', id: pl.id }); });
        side.append(b);
      }
      li.append(main, side);
      return li;
    }));
  }

  // ---------- apps de Windows ----------
  // «bloat» es la lista corta del catálogo (modo simple e ISO). La vista Apps usa el inventario completo: «apps».
  let bloat = [];
  function renderBloat(list) {
    bloat = list;
    isoApps();
    smApps();
    if (!$('view-apps').hidden) send({ cmd: 'tweaksList' });
  }

  const AP_CAT = { protected: 'Sistema protegido', useful: 'Útil', optional: 'Opcional', oem: 'Del fabricante', unknown: 'Desconocida' };
  const AP_RISK = { bajo: 'Riesgo bajo', medio: 'Riesgo medio', alto: 'Riesgo alto' };
  const AP_ORIGIN = { microsoft: 'Microsoft', oem: 'Fabricante', third: 'Terceros' };
  const AP_REC = { A: 'Se puede volver a registrar', B: 'Vuelve desde Microsoft Store', C: 'Recuperación manual', D: 'No se recupera sola' };
  const AP_ACTION = {
    'remove-user': 'Quitar de tu usuario', deprovision: 'Quitar el aprovisionamiento (usuarios nuevos)',
    'remove-user+deprovision': 'Quitar de tu usuario y de los usuarios nuevos', 'win32-msi': 'Abrir su desinstalador (MSI)',
    'win32-settings': 'Abrir Configuración de Windows para desinstalarlo', none: 'No se hace nada',
  };
  const AP_STATE = {
    removed: 'Quitada', gone: 'Ya no estaba', uninstalled: 'Desinstalado', opened: 'Abierto: termina en Configuración',
    skipped: 'Saltada', failed: 'Falló', 'cancelled-by-user': 'Cancelado en el asistente', 'not-started': 'Sin empezar',
    cancelled: 'Cancelado', registered: 'Vuelta a registrar', pending: 'Sin terminar',
  };
  const AP_OP = { 'remove-user': 'Quitar de tu usuario', deprovision: 'Quitar aprovisionamiento', 'remove-user+deprovision': 'Quitar de tu usuario y aprovisionamiento',
    'win32-msi': 'Desinstalar programa', 'win32-settings': 'Desinstalar programa', 'restore-register': 'Volver a registrar', 'restore-store': 'Abrir en Microsoft Store' };
  // Dos pestañas: Programas (cada uno con su botón Desinstalar) y Apps de Windows (se marcan y se revisa el plan).
  // Lo que Windows necesita no se puede quitar: queda oculto al final y se ve con «Mostrar». Antes había tres modos y en
  // el que abría por defecto no se podía marcar nada.
  let apData = null, apTab = null, apQ = '', apShowProt = false, apPlanNow = null, apBusy = false, apUnKey = null, apIdle = 0;
  const apMode = 'advanced';   // el plan lo vuelve a comprobar todo en el backend; lo protegido nunca entra
  const apSel = new Map();   // clave -> también quitar el aprovisionamiento

  const apAll = () => (apData ? [...apData.apps, ...apData.win32] : []);
  const apFind = (k) => apAll().find((x) => x.key === k);
  const apProt = (a) => !!a.blocked || a.category === 'protected' || a.minMode === 'never';
  // ¿se puede marcar? Lo protegido nunca; los programas no se marcan, tienen su botón
  function apCan(a) {
    if (apProt(a) || a.kind === 'win32') return false;
    return a.me || a.provisioned;
  }
  const apOfTab = (a, t = apTab) => (t === 'programs' ? a.kind === 'win32' : a.kind !== 'win32');
  // días desde la última vez que se usó, o null si Windows/Steam no lo anotaron (sin dato: nunca cuenta como «sin usar»)
  const apIdleDays = (a) => (a.lastUsed ? Math.floor((Date.now() - Date.parse(`${a.lastUsed}T00:00:00`)) / 864e5) : null);
  const apIsIdle = (a) => { const d = apIdleDays(a); return d !== null && d >= apIdle; };
  // ¿coincide con lo buscado? Esto NO mira la pestaña: lo que se busca tiene que aparecer esté donde esté.
  function apHit(a) {
    if (apIdle && (apProt(a) || !apIsIdle(a))) return false;
    if (!apQ) return true;
    const t = `${a.display} ${a.name} ${a.publisher} ${a.family} ${AP_CAT[a.category] || ''} ${window.vigiaI18n.t(AP_CAT[a.category] || '')}`.toLowerCase();
    return apQ.split(/\s+/).every((w) => t.includes(w));
  }
  function apMatches(a) {
    return apOfTab(a) && apHit(a);
  }
  const apOtherTab = () => (apTab === 'programs' ? 'apps' : 'programs');
  const apTabName = (t) => (t === 'programs' ? 'Programas' : 'Apps de Windows');
  // cuántas coinciden en la otra pestaña (sin contar lo que no se puede quitar)
  const apHitsIn = (t) => apAll().filter((a) => apOfTab(a, t) && !apProt(a) && apHit(a)).length;

  function renderApps(d) {
    apData = d; apBusy = false;
    busyBtn($('ap-scan'), false, 'Analizar');
    $('ap-export').disabled = !d.ok;
    if (!d.ok) {
      $('ap-bar').hidden = true;
      $('ap-list').replaceChildren(el('li', 'empty', `No pude leer las apps: ${d.error || 'error desconocido'}. No se muestra una lista vacía como si no hubiera nada; vuelve a analizar.`));
      apHistory(d.history || []);
      return;
    }
    for (const k of [...apSel.keys()]) { const a = apFind(k); if (!a || !apCan(a)) apSel.delete(k); }
    if (apUnKey && !apFind(apUnKey)) apUnKey = null;
    const free = (t) => apAll().filter((a) => apOfTab(a, t) && !apProt(a)).length;
    // abre en Programas; si no hay ninguno que se pueda desinstalar, en Apps
    if (!apTab) apSetTab(free('programs') || !free('apps') ? 'programs' : 'apps', true);
    const warn = [];
    if (d.managed) warn.push('Este PC lo administra una organización: sus directivas mandan. Si una impide quitar algo, Vigia avisa y no la salta.');
    if (d.storeBlocked) warn.push('Microsoft Store está bloqueada por directiva: lo que quites no se podrá reinstalar desde ahí.');
    const back = d.apps.filter((a) => a.returned).map((a) => a.display);
    if (back.length) warn.push(`Volvieron después de quitarlas (por ejemplo, tras una actualización de Windows): ${back.join(', ')}. No se quitan solas; decide tú.`);
    // «Access is denied» / «requires elevation» sin permisos de administrador: no afecta a lo que ves (avisos solo si afectan)
    const noAdmin = (w) => !d.allUsers && /^(allusers|provisioned):/i.test(w) && /denied|elevation|0x80070005|0x800702e4/i.test(w);
    const other = (d.warnings || []).filter((w) => !noAdmin(w));
    for (const w of other) warn.push(w);
    $('ap-warn').replaceChildren(...warn.map((w) => el('p', 'src', w)));
    $('ap-warn').hidden = !warn.length;
    $('ap-warn').classList.toggle('lv-warn', !!d.storeBlocked || !!other.length);
    apDraw();
    apHistory(d.history || []);
    send({ cmd: 'bloatList' });
  }

  function apSetTab(t, quiet) {
    apTab = t;
    document.querySelectorAll('#ap-tabs button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tab === t)));
    $('ap-tab-note').textContent = t === 'programs'
      ? 'Cada programa se desinstala con su propio desinstalador: tú confirmas en su ventana.'
      : 'Marca las que no uses y revisa el plan antes de quitarlas. Solo se quitan de tu usuario.';
    if (!quiet) { apShowProt = false; apDraw(); }
  }
  document.querySelectorAll('#ap-tabs button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.tab !== apTab) apSetTab(b.dataset.tab); }));
  // Modo simple: «solo salen algunas» → Apps de Windows, ya en la pestaña de apps (no en Programas)
  $('sm-more-go').addEventListener('click', () => { goView('apps'); apSetTab('apps', !apData); });

  // instalado hace 7 días o menos (fecha que el propio programa guarda en Windows; no todos la guardan)
  const apNew = (a) => !!a.installed && (Date.now() - Date.parse(`${a.installed}T00:00:00`)) / 864e5 <= 7;
  function apMeta(a) {
    const m = [a.publisher || 'Editor desconocido'];
    if (a.version) m.push(`v${a.version}`);
    if (a.kind === 'win32') m.push(a.scope === 'machine' ? 'Para todo el equipo' : 'Solo tu usuario');
    if (a.kind === 'win32' && a.sizeKb > 0) m.push(gb(a.sizeKb * 1024));
    const inst = a.kind === 'win32' && a.installed;
    if (inst) m.push(`Instalado el ${new Date(`${a.installed}T00:00:00`).toLocaleDateString()}`);
    if (a.lastUsed && !apProt(a)) m.push(`Usado por última vez el ${new Date(`${a.lastUsed}T00:00:00`).toLocaleDateString()}`);
    if (!inst && a.category !== 'protected' && AP_CAT[a.category]) m.unshift(AP_CAT[a.category]);
    return m.join(' · ');
  }

  function apRow(a) {
    const prot = apProt(a);
    const li = el('li', `row ap-row${prot ? ' off-limits' : ''}${a.kind === 'win32' ? ' ap-prog' : ''}`);
    const body = el('div', 'ap-body');
    const title = el('strong', null, a.display);
    if (a.kind === 'win32') title.setAttribute('translate', 'no');   // nombre del registro: «X de Y» no es una frase nuestra
    if (a.kind === 'win32' && apNew(a)) { li.classList.add('ap-new'); body.append(title, document.createTextNode(' '), el('span', 'ap-new-tag', 'Nuevo')); }
    else body.append(title);
    body.append(el('p', 'src', apMeta(a)));
    if (prot) {
      body.append(el('p', 'src why', a.blocked || 'Lo necesita Windows o un juego: no se puede quitar.'));
      li.append(body, el('span', 'state', 'Protegido'));
      return li;
    }
    if (a.kind === 'win32' && a.broken) {
      body.append(el('p', 'src why', 'Su desinstalador ya no está. Vigia puede buscar lo que dejó y quitar su entrada de la lista.'));
      const b = el('button', 'btn', apUnKey === a.key ? 'Buscando…' : 'Quitar a la fuerza'); b.type = 'button';
      b.disabled = !!apUnKey;
      b.addEventListener('click', async () => {
        if (!(await ask(`Quitar ${a.display} a la fuerza`, 'Vigia busca sus carpetas y su registro y te los enseña. No se quita nada hasta que lo marques y confirmes.', 'Buscar restos'))) return;
        apUnKey = a.key; apDraw(); send({ cmd: 'appsForce', key: a.key });
      });
      li.append(body, b);
      return li;
    }
    if (a.kind === 'win32') {
      if (a.why) body.append(el('p', 'src', a.why));
      const run = apUnKey === a.key;
      const b = el('button', 'btn', run ? 'En su ventana…' : 'Desinstalar'); b.type = 'button';
      b.disabled = !!apUnKey; if (run) b.setAttribute('aria-busy', 'true');
      b.addEventListener('click', () => apUninstall(a));
      li.append(body, b);
      return li;
    }
    const cb = el('input'); cb.type = 'checkbox'; cb.id = `ap-${a.key}`; cb.disabled = !apCan(a); cb.checked = apSel.has(a.key);
    cb.addEventListener('change', () => {
      if (cb.checked) apSel.set(a.key, false); else apSel.delete(a.key);
      const n = apRow(a); li.replaceWith(n); n.querySelector('input').focus(); apDraw(true);
    });
    const lab = el('label', 'ap-body'); lab.htmlFor = cb.id; lab.append(...body.childNodes);
    if (a.detail) lab.append(el('p', 'src', a.detail));
    const facts = [];
    if (!a.me) facts.push('Solo está para usuarios nuevos');
    if (a.others > 0) facts.push(plural(a.others, 'usuario más', 'usuarios más'));
    if (AP_RISK[a.risk] && a.risk !== 'bajo') facts.push(AP_RISK[a.risk]);
    if (a.recovery && AP_REC[a.recovery]) facts.push(AP_REC[a.recovery]);
    if (facts.length) lab.append(el('p', 'src', facts.join(' · ')));
    if (a.dependents?.length) lab.append(el('p', 'src why', `La usan: ${a.dependents.join(', ')}`));
    if (a.provisioned && apSel.has(a.key)) {
      const dl = el('label', 'chk ap-deprov'); const d = el('input'); d.type = 'checkbox'; d.checked = !!apSel.get(a.key);
      d.addEventListener('change', () => { apSel.set(a.key, d.checked); apDraw(true); });
      dl.append(d, el('span', null, 'También quitar el aprovisionamiento (usuarios nuevos)'));
      lab.append(dl);
    }
    li.append(cb, lab, el('span', `state ap-cat-${a.category}`, AP_CAT[a.category] || ''));
    return li;
  }

  async function apUninstall(a) {
    if (apUnKey) return;
    if (!(await ask(`Desinstalar ${a.display}`, 'Se abre su desinstalador y tú confirmas en esa ventana. Al terminar, Vigia quita sola lo que deje: carpetas a la Papelera y registro con copia.', 'Desinstalar'))) return;
    apUnKey = a.key;
    $('ap-result').textContent = ''; $('ap-result').classList.remove('bad');
    apDraw();
    send({ cmd: 'appsUninstall', key: a.key });
  }
  function apUninstalled(p) {
    const a = apFind(p.key);
    apUnKey = null;
    const name = a ? a.display : p.key;
    const ok = p.state === 'uninstalled' || p.state === 'gone';
    // nombre y mensaje en nodos aparte: el mensaje se traduce entero aunque el nombre no esté en el diccionario
    const nb = el('b', null, name); nb.setAttribute('translate', 'no');
    $('ap-result').replaceChildren(nb, document.createTextNode(' — '), el('span', null, p.state === 'uninstalled' ? AP_STATE.uninstalled : p.message || AP_STATE[p.state] || p.state));
    $('ap-result').classList.toggle('bad', p.state === 'failed' || p.state === 'protected');
    if (ok) changed();
    if (p.state === 'uninstalled') { $('ap-left').hidden = true; $('ap-left-sub').textContent = 'Buscando lo que dejó…'; }
    apDraw();
  }

  // ---- restos: lo que dejó un programa. Lo de tu usuario se puede marcar; lo de todo el equipo, solo con Vigia como administrador
  let apLeft = null, apLeftBk = null;
  const apLeftSel = new Set();
  const AP_LEFT_KIND = { folder: 'Carpeta', regkey: 'Registro', entry: 'Entrada en «Desinstalar programas»' };
  function apLeftShow(p) {
    if (p.mode === 'force') apUnKey = null;
    $('ap-left').classList.remove('auto'); $('ap-left-list').hidden = false; $('ap-left-go').hidden = false;
    $('ap-left-h').textContent = 'Lo que dejó'; $('ap-left-close').textContent = 'Dejarlo así';
    apLeft = p; apLeftBk = null; apLeftSel.clear();
    const items = p.items || [];
    for (const i of items) if (i.canRemove) apLeftSel.add(i.id);
    $('ap-left').hidden = false;
    $('ap-left-undo').hidden = true;
    $('ap-left-result').textContent = ''; $('ap-left-result').classList.remove('bad');
    const sub = $('ap-left-sub'); sub.replaceChildren();
    const pn = el('b', null, p.program); pn.setAttribute('translate', 'no');
    if (p.error) sub.append(document.createTextNode(p.error));
    else if (!items.length) sub.append(pn, document.createTextNode(' — no dejó nada en los sitios donde mira Vigia.'));
    else sub.append(pn, document.createTextNode(` — ${plural(items.length, 'cosa encontrada', 'cosas encontradas')}. Revisa la lista: solo se quita lo marcado.`));
    $('ap-left-list').replaceChildren(...items.map((i) => {
      const li = el('li', `row ap-left-row${i.canRemove ? '' : ' off-limits'}`);
      const cb = el('input'); cb.type = 'checkbox'; cb.id = `apl-${i.id}`; cb.disabled = !i.canRemove; cb.checked = apLeftSel.has(i.id);
      cb.dataset.id = i.id;
      cb.addEventListener('change', () => { if (cb.checked) apLeftSel.add(i.id); else apLeftSel.delete(i.id); apLeftBar(); });
      const lab = el('label', 'ap-body'); lab.htmlFor = cb.id;
      const what = [AP_LEFT_KIND[i.kind] || i.kind];
      if (i.kind === 'folder') what.push(i.bytes > 0 ? gb(i.bytes) : 'vacía');
      if (i.kind === 'folder' && i.files > 0) what.push(plural(i.files, 'archivo', 'archivos'));
      if (i.kind !== 'folder' && i.files > 0) what.push(plural(i.files, 'valor o subclave', 'valores o subclaves'));
      lab.append(el('code', 'ap-left-path', i.where), el('p', 'src', what.join(' · ')));
      if (i.why) lab.append(el('p', 'src why', i.why));
      li.append(cb, lab);
      if (!i.canRemove && i.kind === 'folder') {
        const o = el('button', 'btn', 'Abrir'); o.type = 'button';
        o.addEventListener('click', () => send({ cmd: 'appsLeftOpen', token: p.token, id: i.id }));
        li.append(o);
      }
      return li;
    }));
    apLeftBar();
    apDraw();
  }
  // al desinstalar los restos ya se quitaron solos (Program.cs › Leftovers.AfterUninstall): aquí solo se cuenta qué pasó.
  // Sin casillas ni «Quitar lo marcado»; lo que se quedó (abierto, de otro programa, pide administrador) se enseña con su motivo.
  function apLeftAuto(p) {
    const scan = p.scan || {}, d = p.done, items = scan.items || [];
    apLeft = null; apLeftBk = d?.backupId || null; apLeftSel.clear();
    const kept = items.filter((i) => !i.canRemove);
    const pn = el('b', null, scan.program || ''); pn.setAttribute('translate', 'no');
    if (!items.length) {
      $('ap-result').append(document.createTextNode(' '), el('span', null, 'No dejó restos.'));
      $('ap-left').hidden = true; apDraw(); return;
    }
    // todo salió bien y no quedó nada: basta la línea «X — Desinstalado» (el aviso previo ya dijo adónde va cada cosa).
    // El panel solo sale si algo se quedó sin tocar o falló.
    if (d && !kept.length && !d.failed && !d.errors?.length && (d.removed || d.gone)) {
      $('ap-left').hidden = true;
      if (d.removed) changed();
      apDraw(); return;
    }
    const lines = [];
    if (d) {
      const gone = items.filter((i) => i.canRemove);
      const f = gone.filter((i) => i.kind === 'folder').length, r = gone.length - f;
      // el reparto por tipo solo es exacto si todo lo marcado se quitó; si no, se cuenta el total
      const exact = !d.gone && !d.failed;
      if (exact && d.removed && f && d.recycled) lines.push(`Carpetas a la Papelera: ${f}.`);
      if (exact && d.removed && r && d.backupId) lines.push(`Claves del registro borradas (con copia): ${r}.`);
      if (!exact && d.removed) lines.push(`Quitado: ${plural(d.removed, 'cosa', 'cosas')}.`);
      if (!exact && d.removed && d.recycled) lines.push('Las carpetas están en la Papelera de reciclaje.');
      if (d.gone) lines.push(`Ya lo había borrado su desinstalador: ${d.gone}.`);
      if (d.bytes > 0) lines.push(`Espacio liberado: ${gb(d.bytes)}.`);
      if (d.errors?.length) lines.push(...d.errors);
      if (!d.removed && !d.gone && !d.errors?.length) lines.push('No se quitó nada.');
    }
    if (kept.length) lines.push(`Se quedó sin tocar: ${kept.length}.`);
    $('ap-left-h').textContent = d?.removed || d?.gone ? 'Restos quitados' : 'Lo que dejó';
    const sub = $('ap-left-sub'); sub.replaceChildren(pn);
    // una frase por trozo: así cada una se traduce entera (unidas, «Espacio liberado: {0}.» se tragaba la siguiente)
    $('ap-left-result').replaceChildren(...lines.flatMap((x, i) => (i ? [document.createTextNode(' '), el('span', null, x)] : [el('span', null, x)])));
    $('ap-left-result').classList.toggle('bad', !!d?.failed);
    $('ap-left-list').replaceChildren(...kept.map((i) => {
      const li = el('li', 'row');
      li.classList.add('ap-left-row', 'off-limits');
      const lab = el('div', 'ap-body');
      lab.append(el('code', 'ap-left-path', i.where));
      if (i.why) lab.append(el('p', 'src why', i.why));
      li.append(lab);
      if (i.kind === 'folder') {
        const o = el('button', 'btn', 'Abrir'); o.type = 'button';
        o.addEventListener('click', () => send({ cmd: 'appsLeftOpen', token: scan.token, id: i.id }));
        li.append(o);
      }
      return li;
    }));
    $('ap-left-list').hidden = !kept.length;
    $('ap-left').classList.add('auto');
    $('ap-left-go').hidden = true;
    $('ap-left-close').textContent = 'Cerrar';
    $('ap-left-undo').hidden = !apLeftBk;
    $('ap-left').hidden = false;
    if (d?.removed) changed();
    apDraw();
  }
  function apLeftBar() {
    const n = apLeftSel.size;
    const go = $('ap-left-go');
    go.disabled = !n || !apLeft?.token;
    go.textContent = n ? `Quitar lo marcado (${n})` : 'Quitar lo marcado';
  }
  $('ap-left-close').addEventListener('click', () => { $('ap-left').hidden = true; apLeft = null; });
  $('ap-left-go').addEventListener('click', async () => {
    if (!apLeft || !apLeftSel.size) return;
    const items = apLeft.items.filter((i) => apLeftSel.has(i.id));
    const f = items.filter((i) => i.kind === 'folder').length, r = items.length - f;
    const parts = [];
    if (f) parts.push(`${plural(f, 'carpeta', 'carpetas')} a la Papelera`);
    if (r) parts.push(`${plural(r, 'clave', 'claves')} del registro (con copia antes)`);
    if (!(await ask(`Quitar los restos de ${apLeft.program}`, `${parts.join(' y ')}. Lo que no marcaste no se toca.`, 'Quitar'))) return;
    busyBtn($('ap-left-go'), true, 'Quitando…');
    send({ cmd: 'appsLeftClean', token: apLeft.token, ids: [...apLeftSel] });
  });
  $('ap-left-undo').addEventListener('click', () => { if (!apLeftBk) return; busyBtn($('ap-left-undo'), true, 'Volviendo…'); send({ cmd: 'backupRestore', id: apLeftBk }); });
  function apLeftDone(d) {
    busyBtn($('ap-left-go'), false, 'Quitar lo marcado');
    const r = $('ap-left-result');
    const msg = [];
    if (d.removed) msg.push(`Quitado: ${plural(d.removed, 'cosa', 'cosas')}${d.bytes > 0 ? ` (${gb(d.bytes)} liberados)` : ''}.`);
    if (d.recycled) msg.push('Las carpetas están en la Papelera de reciclaje.');
    if (d.gone) msg.push(`Ya lo había borrado su desinstalador: ${d.gone}.`);
    if (d.errors?.length) msg.push(d.errors.join(' '));
    if (!d.removed && !d.gone && !d.errors?.length) msg.push('No se quitó nada.');
    r.textContent = msg.join(' ');
    r.classList.toggle('bad', !!d.failed);
    apLeftBk = d.backupId || null;
    $('ap-left-undo').hidden = !apLeftBk;
    $('ap-left-go').disabled = true;
    $('ap-left-list').querySelectorAll('input').forEach((c) => { c.disabled = true; });
    if (apLeft) apLeft.token = '';
    if (d.removed) changed();
  }

  function apDraw(selOnly) {
    if (!apData) return;
    // los números de las pestañas siguen a la búsqueda: así se ve de un golpe dónde está lo buscado
    $('ap-n-programs').textContent = String(apHitsIn('programs'));
    $('ap-n-apps').textContent = String(apHitsIn('apps'));
    if (!selOnly) {
      const items = apAll().filter(apMatches);
      if (apIdle) items.sort((x, y) => x.lastUsed.localeCompare(y.lastUsed));   // lo que más tiempo lleva sin usarse, primero
      apIdleNote();
      const free = items.filter((a) => !apProt(a)), prot = items.filter(apProt);
      const frag = document.createDocumentFragment();
      free.forEach((a) => frag.append(apRow(a)));
      // Lo buscado puede estar en la otra pestaña: antes se decía «Nada coincide» y ahí se quedaba
      // la gente (Spotify es una app de la Store y se buscaba en Programas).
      const fuera = (apQ || apIdle) ? apHitsIn(apOtherTab()) : 0;
      const irAlOtro = () => {
        const nom = window.vigiaI18n.t(apTabName(apOtherTab()));
        const b = el('button', 'linkish', window.vigiaI18n.t('Ver en {0} ({1})').replace('{0}', nom).replace('{1}', String(fuera)));
        b.addEventListener('click', () => apSetTab(apOtherTab()));
        return b;
      };
      if (!free.length) {
        // si lo buscado está en la otra pestaña, eso es lo único que hay que decir: antes salía
        // «Nada coincide con la búsqueda» y la gente se quedaba ahí
        const li = el('li', 'empty', fuera ? 'Aquí no hay nada con eso, pero en la otra pestaña sí.'
          : apIdle && !apQ ? 'Nada lleva tanto tiempo sin usarse (de lo que tiene dato).' : apQ ? 'Nada coincide con la búsqueda.'
          : apTab === 'programs' ? 'No hay programas que se puedan desinstalar.' : 'Tu Windows ya no trae apps de sobra: lo que queda lo necesita Windows.');
        if (fuera) { li.append(document.createTextNode(' '), irAlOtro()); }
        frag.append(li);
      } else if (fuera) {
        const li = el('li', 'empty', 'Hay más que coinciden en la otra pestaña.');
        li.append(document.createTextNode(' '), irAlOtro());
        frag.append(li);
      }
      if (apShowProt) prot.forEach((a) => frag.append(apRow(a)));
      $('ap-list').replaceChildren(frag);
      $('ap-more').hidden = !prot.length;
      if (prot.length) {
        const b = el('button', 'linkish', apShowProt ? 'Ocultar' : 'Mostrar');
        b.addEventListener('click', () => { apShowProt = !apShowProt; apDraw(); });
        $('ap-more').replaceChildren(document.createTextNode(`No se pueden quitar (${prot.length}): partes de Windows, drivers, runtimes y antitrampas. `), b);
      }
      $('ap-none').hidden = true;
    }
    const sel = [...apSel.keys()].map(apFind).filter(Boolean);
    const risky = sel.filter((a) => a.risk !== 'bajo' || a.category !== 'optional').length;
    const dep = [...apSel.values()].filter(Boolean).length;
    let t = plural(sel.length, 'seleccionada', 'seleccionadas');
    if (risky) t += ` · ${plural(risky, 'con riesgo o útil', 'con riesgo o útiles')}`;
    if (dep) t += ` · ${plural(dep, 'aprovisionamiento', 'aprovisionamientos')}`;
    $('ap-bar-t').textContent = t;
    $('ap-bar').hidden = !sel.length;
    $('ap-review').disabled = !sel.length || apBusy;
    $('ap-clear').disabled = !sel.length;
    $('ap-rec').hidden = apTab !== 'apps' || !apAll().some((a) => a.recommended && apCan(a) && !apSel.has(a.key));
  }
  function apNone() { $('ap-none').hidden = true; }

  // «Sin usar desde hace…»: solo entra lo que tiene fecha de último uso; lo que no la tiene se cuenta aparte, no se adivina
  function apIdleNote() {
    const n = $('ap-idle-note');
    n.hidden = !apIdle;
    if (!apIdle) return;
    const pool = apAll().filter((a) => apOfTab(a) && !apProt(a));
    const idle = pool.filter(apIsIdle).length, none = pool.filter((a) => !a.lastUsed).length;
    const u = apData.usage || {};
    const parts = [`Sin usar desde hace ${$('ap-idle').selectedOptions[0].textContent}: ${idle}.`];
    if (none) parts.push(`Sin dato de uso: ${none}. Windows no anotó cuándo se abrieron, así que no salen aquí.`);
    if (!u.start && !u.prefetch) parts.push('Este Windows no está anotando qué programas abres (lo de Inicio está apagado o parado y el servicio SysMain no actualiza su caché), así que solo se ve lo de la última semana y los juegos de Steam.');
    n.textContent = parts.join(' ');
    n.classList.toggle('lv-warn', !u.start && !u.prefetch);
  }
  $('ap-idle').addEventListener('change', () => { apIdle = Number($('ap-idle').value) || 0; apShowProt = false; apDraw(); });

  let apQTimer = 0;
  $('ap-q').addEventListener('input', () => { clearTimeout(apQTimer); apQTimer = setTimeout(() => { apQ = $('ap-q').value.trim().toLowerCase(); apDraw(); }, 120); });
  $('ap-scan').addEventListener('click', () => { if (apBusy) return; busyBtn($('ap-scan'), true, 'Analizando…'); send({ cmd: 'appsScan', force: true }); });
  $('ap-export').addEventListener('click', () => { busyBtn($('ap-export'), true, 'Exportando…'); send({ cmd: 'appsExport' }); });
  $('ap-clear').addEventListener('click', () => { apSel.clear(); apClosePlan(); apDraw(); });
  $('ap-rec').addEventListener('click', () => {
    for (const a of apAll()) if (a.recommended && apCan(a)) apSel.set(a.key, false);
    apDraw();
  });
  const apReq = () => ({ mode: apMode, keys: [...apSel.keys()], deprovision: [...apSel].filter(([, v]) => v).map(([k]) => k) });
  $('ap-review').addEventListener('click', () => { busyBtn($('ap-review'), true, 'Revisando…'); send({ cmd: 'appsPreview', ...apReq() }); });

  function apClosePlan() { apPlanNow = null; $('ap-plan').hidden = true; $('ap-run-result').textContent = ''; }
  function renderAppsPlan(p, note) {
    busyBtn($('ap-review'), false, 'Revisar selección');
    apPlanNow = p;
    const s = p.summary;
    const sum = [
      ['Seleccionadas', s.selected], ['Listas para quitar', s.ready], ['Protegidas (no se tocan)', s.protected], ['No compatibles', s.unsupported],
      ['Piden administrador', s.admin], ['Usuarios afectados', s.users || '—'], ['Aprovisionamientos que cambian', s.deprovision],
      ['Sin restauración automática', s.noAutoRestore], ['Abiertas (ciérralas antes)', s.running], ['Reinicio', s.restart],
    ];
    $('ap-sum').replaceChildren(...sum.map(([t, v]) => { const w = el('div'); w.append(el('dt', null, t), el('dd', null, String(v))); return w; }));
    $('ap-plan-list').replaceChildren(...p.items.map((i) => {
      const li = el('li', `row ap-pi${i.ok ? '' : ' off-limits'}`);
      li.append(el('span', `pill ${i.ok ? (i.running.length ? 'lv-warn' : 'lv-ok') : 'lv-bad'}`, i.ok ? (i.running.length ? 'Abierta' : 'Se hace') : 'No se hace'));
      const b = el('div'); b.append(el('strong', null, i.display), el('p', null, AP_ACTION[i.action] || i.action));
      if (i.problem) b.append(el('p', 'src why', i.problem));
      if (i.keep) b.append(el('p', 'src', `Se conserva: ${i.keep}`));
      for (const c of i.consequences || []) b.append(el('p', 'src', c));
      if (i.dependents?.length) b.append(el('p', 'src why', `La usan: ${i.dependents.join(', ')}`));
      if (i.ok && i.recoveryText) { const r = el('p', 'src ap-kv'); r.append(el('b', null, AP_REC[i.recovery] || 'Recuperación'), el('span', null, i.recoveryText)); b.append(r); }
      const tags = [i.users, i.admin ? 'Pide administrador' : '', i.publisher].filter(Boolean);
      if (tags.length) b.append(el('p', 'src', tags.join(' · ')));
      li.append(b, el('span', 'state', i.version ? `v${i.version}` : ''));
      return li;
    }));
    const okN = p.items.filter((i) => i.ok).length;
    $('ap-agree').checked = false; $('ap-agree2').checked = false;
    $('ap-agree2-row').hidden = !s.deprovision;
    $('ap-go').disabled = true; $('ap-go').hidden = false; $('ap-back').hidden = false; $('ap-stop').hidden = true;
    $('ap-agree').disabled = !okN;
    $('ap-steps').hidden = true; $('ap-steps').replaceChildren();
    $('ap-run-result').textContent = note || (okN ? '' : 'Nada de la selección se puede quitar; mira el motivo en cada una.');
    $('ap-run-result').classList.toggle('bad', !!note);
    $('ap-plan').hidden = false;
    $('ap-plan').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  const apGoReady = () => { $('ap-go').disabled = !apPlanNow || !$('ap-agree').checked || (apPlanNow.summary.deprovision > 0 && !$('ap-agree2').checked); };
  $('ap-agree').addEventListener('change', apGoReady);
  $('ap-agree2').addEventListener('change', apGoReady);
  $('ap-back').addEventListener('click', apClosePlan);
  $('ap-go').addEventListener('click', () => {
    if (!apPlanNow) return;
    apBusy = true;
    const todo = apPlanNow.items.filter((i) => i.ok);
    $('ap-steps').replaceChildren(...todo.map((i) => { const li = el('li'); li.dataset.key = i.key; li.append(el('i'), el('b', null, i.display)); return li; }));
    $('ap-steps').hidden = false;
    if (todo[0]) $('ap-steps').firstChild.className = 'run';
    $('ap-go').hidden = $('ap-back').hidden = true; $('ap-stop').hidden = false; $('ap-stop').disabled = false;
    $('ap-agree').disabled = $('ap-agree2').disabled = true;
    $('ap-run-result').textContent = 'Quitando de a una…'; $('ap-run-result').classList.remove('bad');
    send({ cmd: 'appsRun', ...apReq(), token: apPlanNow.token });
  });
  $('ap-stop').addEventListener('click', () => { $('ap-stop').disabled = true; $('ap-stop').textContent = 'Cancelando…'; send({ cmd: 'appsCancel' }); });
  function apStep(s) {
    const li = [...$('ap-steps').children].find((x) => x.dataset.key === s.key); if (!li) return;
    const ok = ['removed', 'gone', 'uninstalled', 'opened'].includes(s.state);
    li.className = ok ? 'ok' : 'warn';
    li.querySelector('small')?.remove();
    li.append(el('small', null, `${AP_STATE[s.state] || s.state}${s.error ? `: ${s.error}` : ''}`));
    const next = li.nextElementSibling; if (next && !next.className) next.className = 'run';
  }
  function apDone(r) {
    apBusy = false;
    $('ap-stop').hidden = true; $('ap-stop').textContent = 'Cancelar lo que falta';
    $('ap-agree').disabled = $('ap-agree2').disabled = false;
    if (r.changed && r.newPlan) { renderAppsPlan(r.newPlan, 'Las apps cambiaron desde la vista previa: no se quitó nada. Revisa este plan nuevo.'); return; }
    for (const s of r.steps) apStep(s);
    [...$('ap-steps').children].forEach((li) => { if (li.className === 'run') li.className = ''; });
    const bits = [plural(r.removed, 'hecha', 'hechas')];
    if (r.failed) bits.push(plural(r.failed, 'con error', 'con error'));
    if (r.skipped) bits.push(plural(r.skipped, 'saltada', 'saltadas'));
    if (r.notStarted) bits.push(plural(r.notStarted, 'sin empezar', 'sin empezar'));
    $('ap-run-result').replaceChildren(el('span', null, `${bits.join(' · ')}.`));
    if (r.stopReason) $('ap-run-result').append(' ', el('span', null, r.stopReason));
    $('ap-run-result').classList.toggle('bad', r.failed > 0 || r.stopped);
    $('ap-back').hidden = false; $('ap-back').textContent = 'Cerrar';
    apPlanNow = null; apSel.clear();
  }

  function apHistory(h) {
    $('ap-hist').hidden = !h.length;
    $('ap-hist-list').replaceChildren(...h.map((e) => {
      const li = el('li', 'row ap-hrow');
      const ok = ['removed', 'gone', 'uninstalled', 'registered', 'opened'].includes(e.state);
      li.append(el('span', `pill ${ok ? 'lv-ok' : e.state === 'pending' ? 'lv-warn' : 'lv-bad'}`, AP_STATE[e.state] || e.state));
      const b = el('div');
      b.append(el('strong', null, e.display || e.name));
      b.append(el('p', 'src', `${new Date(e.at).toLocaleString(window.vigiaI18n.locale())} · ${AP_OP[e.op] || e.op}`));
      if (e.error) b.append(el('p', 'src why', e.error));
      if (e.restoreText) b.append(el('p', 'src', e.restoreText));
      else if (e.recovery && AP_REC[e.recovery]) b.append(el('p', 'src', AP_REC[e.recovery]));
      li.append(b);
      if (e.restore === 'A' || e.restore === 'B') {
        const btn = el('button', 'btn', e.restore === 'A' ? 'Volver a registrar' : 'Abrir en Microsoft Store');
        btn.addEventListener('click', async () => {
          const txt = e.restore === 'A' ? 'Vuelve a registrar la app con los archivos que Windows aún guarda. Sus datos de antes no vuelven.' : 'Abre su página en Microsoft Store; la instalas tú desde ahí si sigue publicada.';
          if (!(await ask(e.display || e.name, txt, 'Recuperar'))) return;
          busyBtn(btn, true, 'Recuperando…'); send({ cmd: 'appsRestore', id: e.id });
        });
        li.append(btn);
      } else li.append(el('span', 'state', ''));
      return li;
    }));
  }
  // Sin «Sin anuncios ni apps sugeridas», Windows vuelve a instalar parte de estas apps por su cuenta.
  function apNote(items) {
    const t = items.find((x) => x.id === 'suggestions-off'); const n = $('ap-note');
    if (!t || t.state === 'applied') { n.hidden = true; return; }
    const b = el('button', 'btn', 'Que Windows no las reinstale');
    b.addEventListener('click', () => { busyBtn(b, true, 'Aplicando…'); send({ cmd: 'tweaksApply', ids: ['suggestions-off'] }); });
    n.hidden = false; n.replaceChildren(b);
  }

  // ---------- fondo de VigiaOS ----------
  let wallBk = null;
  function renderWall(w) {
    busyBtn($('wall-set'), false, w.ours ? 'Ya lo tienes puesto' : 'Poner el fondo');
    $('wall-set').disabled = w.ours;
    $('wall-set').hidden = w.ours;   // ya puesto: solo queda la opción de volver
    wallBk = w.backupId;
    $('wall-back').hidden = !(w.ours && w.backupId);
  }
  $('wall-set').addEventListener('click', () => { busyBtn($('wall-set'), true, 'Poniendo…'); send({ cmd: 'wallSet' }); });
  $('wall-back').addEventListener('click', () => { if (!wallBk) return; busyBtn($('wall-back'), true, 'Volviendo…'); send({ cmd: 'backupRestore', id: wallBk }); });
  // ---- puntero del ratón: diseños propios dibujados aquí; el backend los convierte en .cur con varios tamaños
  const PTR_COLORS = [['Blanco', '#f4f4f5'], ['Negro', '#111114'], ['Rojo', '#ff3b3b'], ['Verde neón', '#39ff6a'], ['Azul', '#3b82ff'], ['Amarillo', '#ffd60a'], ['Cian', '#22e1ff'], ['Rosa', '#ff4fd8']];
  const PTR_ARROW = [[4, 4], [4, 100], [27, 79], [42, 112], [57, 105], [42, 73], [74, 73]];
  const PTR_PIXEL = ['B', 'BB', 'BWB', 'BWWB', 'BWWWB', 'BWWWWB', 'BWWWWWB', 'BWWWWWWB', 'BWWWWWWWB', 'BWWWWWWWWB', 'BWWWWWWWWWB', 'BWWWWWWBBBBB', 'BWWWBWWB', 'BWWBBWWB', 'BWB..BWWB', 'BB...BWWB', 'B.....BWWB', '......BWWB', '.......BB'];
  const ptrPoly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  const ptrFillOut = (c, col, ol, w) => { c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = ol; c.stroke(); c.fillStyle = col; c.fill(); };
  const PTR_SHAPES = [
    { id: 'clasica', cat: 'Clásicas', name: 'Clásica', tip: [4, 4], draw: (c, col, ol) => { ptrPoly(c, PTR_ARROW); ptrFillOut(c, col, ol, 10); } },
    { id: 'filosa', cat: 'Filosas', name: 'Filosa', tip: [4, 4], draw: (c, col, ol) => { ptrPoly(c, [[4, 4], [16, 112], [41, 73], [100, 64]]); c.lineJoin = 'miter'; c.miterLimit = 10; c.lineWidth = 8; c.strokeStyle = ol; c.stroke(); c.fillStyle = col; c.fill(); } },
    { id: 'delgada', cat: 'Delgadas', name: 'Delgada', tip: [4, 4], draw: (c, col, ol) => { ptrPoly(c, [[4, 4], [4, 92], [21, 76], [33, 103], [43, 99], [31, 72], [54, 72]]); ptrFillOut(c, col, ol, 7); } },
    { id: 'triangulo', cat: 'Triángulos', name: 'Triángulo', tip: [4, 4], draw: (c, col, ol) => { ptrPoly(c, [[4, 4], [28, 104], [104, 28]]); ptrFillOut(c, col, ol, 10); } },
    { id: 'hueca', cat: 'Huecas', name: 'Hueca', tip: [4, 4], draw: (c, col, ol) => { ptrPoly(c, PTR_ARROW); c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = ol; c.stroke(); c.lineWidth = 8; c.strokeStyle = col; c.stroke(); } },
    { id: 'pixel', cat: 'Pixel', name: 'Pixel', tip: [4, 4], draw: (c, col, ol) => PTR_PIXEL.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') return; c.fillStyle = ch === 'B' ? ol : col; c.fillRect(4 + x * 6, 4 + y * 6, 6, 6); })) },
    { id: 'punto', cat: 'Punto y mira', name: 'Punto', tip: [64, 64], draw: (c, col, ol) => { c.beginPath(); c.arc(64, 64, 24, 0, Math.PI * 2); c.lineWidth = 9; c.strokeStyle = ol; c.stroke(); c.fillStyle = col; c.fill(); } },
    { id: 'mira', cat: 'Punto y mira', name: 'Mira', tip: [64, 64], draw: (c, col, ol) => {
      const arms = () => { c.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(64 + dx * 14, 64 + dy * 14); c.lineTo(64 + dx * 46, 64 + dy * 46); } };
      c.lineCap = 'round'; arms(); c.lineWidth = 13; c.strokeStyle = ol; c.stroke(); arms(); c.lineWidth = 6; c.strokeStyle = col; c.stroke();
      c.beginPath(); c.arc(64, 64, 5, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = ol; c.stroke();
    } },
  ];
  const ptrOutline = (hex) => (hex === '#111114' ? '#f4f4f5' : '#111114');
  const ptrRender = (canvas, shape, hex) => {
    const c = canvas.getContext('2d');
    c.setTransform(canvas.width / 128, 0, 0, canvas.height / 128, 0, 0);
    c.clearRect(0, 0, 128, 128);
    shape.draw(c, hex, ptrOutline(hex));
  };
  let ptrTab = 'styles', ptrCat = 'Todas', ptrPick = { shape: PTR_SHAPES[0], color: PTR_COLORS[0] }, ptrBk = null, ptrImg = null;
  const ptrPad = new Array(256).fill(null);
  let ptrPen = PTR_COLORS[0][1];

  function ptrPreview() {
    const cv = $('ptr-prev'), c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 128, 128);
    if (ptrTab === 'styles') { ptrRender(cv, ptrPick.shape, ptrPick.color[1]); $('ptr-n1').textContent = ptrPick.shape.name; $('ptr-n2').textContent = ptrPick.color[0]; }
    else if (ptrTab === 'draw') { ptrPad.forEach((col, i) => { if (col) { c.fillStyle = col; c.fillRect((i % 16) * 8, Math.floor(i / 16) * 8, 8, 8); } }); $('ptr-n1').textContent = 'Dibujo tuyo'; $('ptr-n2').textContent = '16 × 16'; }
    else { if (ptrImg) ptrFit(c, ptrImg, 128); $('ptr-n1').textContent = 'Tu imagen'; $('ptr-n2').textContent = ptrImg ? `${ptrImg.naturalWidth} × ${ptrImg.naturalHeight}` : 'sin elegir'; }
  }
  function ptrFit(c, img, s) {
    const k = Math.min(s / img.naturalWidth, s / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(img, $('ptr-center').checked ? (s - w) / 2 : 0, $('ptr-center').checked ? (s - h) / 2 : 0, w, h);
  }
  function ptrCats() {
    const box = $('ptr-cats'); box.textContent = '';
    for (const cat of ['Todas', ...new Set(PTR_SHAPES.map((s) => s.cat))]) {
      const b = el('button', 'chipf', cat); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cat === ptrCat));
      b.addEventListener('click', () => { ptrCat = cat; ptrCats(); ptrGrid(); });
      box.append(b);
    }
  }
  function ptrGrid() {
    const box = $('ptr-grid'); box.textContent = '';
    for (const shape of PTR_SHAPES.filter((s) => ptrCat === 'Todas' || s.cat === ptrCat)) for (const color of PTR_COLORS) {
      const b = el('button', 'ptr-tile'); b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(ptrPick.shape === shape && ptrPick.color === color));
      b.title = `${shape.name} · ${color[0]}`; b.setAttribute('aria-label', b.title);
      const cv = document.createElement('canvas'); cv.width = 88; cv.height = 88; ptrRender(cv, shape, color[1]); b.append(cv);
      b.addEventListener('click', () => { ptrPick = { shape, color }; for (const t of box.children) t.setAttribute('aria-checked', String(t === b)); ptrPreview(); });
      box.append(b);
    }
  }
  function ptrPal() {
    const box = $('ptr-pal'); box.textContent = '';
    for (const [name, hex] of [...PTR_COLORS, ['Goma', null]]) {
      const b = el('button', hex ? 'ptr-sw' : 'ptr-sw erase', hex ? '' : 'Goma'); b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(ptrPen === hex)); b.title = name; b.setAttribute('aria-label', name);
      if (hex) b.style.background = hex;
      b.addEventListener('click', () => { ptrPen = hex; ptrPal(); });
      box.append(b);
    }
  }
  function ptrPadDraw() {
    const c = $('ptr-pad').getContext('2d'); c.clearRect(0, 0, 320, 320);
    ptrPad.forEach((col, i) => { if (col) { c.fillStyle = col; c.fillRect((i % 16) * 20, Math.floor(i / 16) * 20, 20, 20); } });
    c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1;
    for (let i = 1; i < 16; i++) { c.beginPath(); c.moveTo(i * 20 + 0.5, 0); c.lineTo(i * 20 + 0.5, 320); c.moveTo(0, i * 20 + 0.5); c.lineTo(320, i * 20 + 0.5); c.stroke(); }
    ptrPreview();
  }
  let ptrPaint = null;
  const ptrCell = (e) => { const r = $('ptr-pad').getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / r.width * 16), y = Math.floor((e.clientY - r.top) / r.height * 16); return x >= 0 && x < 16 && y >= 0 && y < 16 ? y * 16 + x : -1; };
  const ptrDot = (e) => { const i = ptrCell(e); if (i >= 0 && ptrPad[i] !== ptrPaint) { ptrPad[i] = ptrPaint; ptrPadDraw(); } };
  $('ptr-pad').addEventListener('contextmenu', (e) => e.preventDefault());
  $('ptr-pad').addEventListener('pointerdown', (e) => { ptrPaint = e.button === 2 ? null : ptrPen; $('ptr-pad').setPointerCapture(e.pointerId); ptrDot(e); });
  $('ptr-pad').addEventListener('pointermove', (e) => { if (e.buttons) ptrDot(e); });
  $('ptr-clear').addEventListener('click', () => { ptrPad.fill(null); ptrPadDraw(); });
  $('ptr-file').addEventListener('change', () => {
    const f = $('ptr-file').files[0]; ptrImg = null; $('ptr-result').textContent = '';
    if (!f) { ptrPreview(); return; }
    if (f.size > 10 * 1024 * 1024) { $('ptr-result').textContent = 'Esa imagen pesa más de 10 MB; elige una más pequeña.'; $('ptr-result').classList.add('bad'); ptrPreview(); return; }
    const rd = new FileReader();
    rd.onload = () => { const img = new Image(); img.onload = () => { ptrImg = img; ptrPreview(); }; img.onerror = () => { $('ptr-result').textContent = 'No pude abrir esa imagen.'; $('ptr-result').classList.add('bad'); }; img.src = rd.result; };
    rd.readAsDataURL(f);
  });
  $('ptr-center').addEventListener('change', ptrPreview);
  for (const b of $('ptr-tabs').children) b.addEventListener('click', () => {
    ptrTab = b.dataset.tab;
    for (const t of $('ptr-tabs').children) t.setAttribute('aria-checked', String(t === b));
    $('ptr-styles').hidden = ptrTab !== 'styles'; $('ptr-draw').hidden = ptrTab !== 'draw'; $('ptr-img').hidden = ptrTab !== 'img';
    $('ptr-center-row').hidden = ptrTab === 'styles';
    $('ptr-result').textContent = ''; $('ptr-result').classList.remove('bad');
    ptrPreview();
  });
  /** El puntero elegido como PNG cuadrado (cabe en un mensaje: si pesa mucho se hace más pequeño). */
  function ptrExport() {
    for (const s of [128, 96, 64]) {
      const cv = document.createElement('canvas'); cv.width = s; cv.height = s; const c = cv.getContext('2d');
      let tip = [0, 0], pixel = false;
      if (ptrTab === 'styles') { ptrRender(cv, ptrPick.shape, ptrPick.color[1]); tip = ptrPick.shape.tip.map((v) => v / 127); }
      else if (ptrTab === 'draw') {
        if (!ptrPad.some(Boolean)) return { error: 'Dibuja algo primero.' };
        c.imageSmoothingEnabled = false; ptrPad.forEach((col, i) => { if (col) { c.fillStyle = col; c.fillRect((i % 16) * s / 16, Math.floor(i / 16) * s / 16, s / 16, s / 16); } });
        pixel = true; tip = $('ptr-center').checked ? [0.5, 0.5] : [0, 0];
      } else {
        if (!ptrImg) return { error: 'Elige una imagen primero.' };
        ptrFit(c, ptrImg, s); tip = $('ptr-center').checked ? [0.5, 0.5] : [0, 0];
      }
      const png = cv.toDataURL('image/png');
      if (png.length <= 60000 + 22) return { png, hx: tip[0], hy: tip[1], pixel };
    }
    return { error: 'Esa imagen tiene demasiado detalle para un puntero; prueba con una más simple.' };
  }
  function renderPtr(p) {
    ptrBk = p.backupId;
    busyBtn($('ptr-set'), false, 'Usar este puntero');
    busyBtn($('ptr-back'), false, 'Volver al de antes');
    busyBtn($('ptr-win'), false, 'Poner el de Windows');
    $('ptr-back').hidden = !p.backupId;
    $('ptr-win').hidden = p.windows;
    if (p.ours) $('ptr-hand').checked = p.hand;
  }
  $('ptr-set').addEventListener('click', () => {
    const x = ptrExport();
    $('ptr-result').classList.toggle('bad', !!x.error); $('ptr-result').textContent = x.error || '';
    if (x.error) return;
    busyBtn($('ptr-set'), true, 'Poniendo…');
    send({ cmd: 'ptrSet', png: x.png, hx: x.hx, hy: x.hy, pixel: x.pixel, hand: $('ptr-hand').checked });
  });
  $('ptr-back').addEventListener('click', () => { if (!ptrBk) return; busyBtn($('ptr-back'), true, 'Volviendo…'); send({ cmd: 'backupRestore', id: ptrBk }); });
  $('ptr-win').addEventListener('click', () => { busyBtn($('ptr-win'), true, 'Poniendo…'); send({ cmd: 'ptrWin' }); });
  $('ptr-size').addEventListener('click', () => send({ cmd: 'sugOpen', key: 'mousepointer' }));
  ptrCats(); ptrGrid(); ptrPal(); ptrPadDraw();

  // ---------- BIOS ----------
  // Al entrar se lee sola, como Drivers (lo pidió el dueño, 2026-11-16): sale la animación y, al acabar, los datos.
  // Solo lee; los cambios siguen pasando por su diálogo de riesgos. «Analizar» vuelve a leer.
  let biosStarted = false, biosAskOff = false;
  function biosStart() {
    biosStarted = true; biosAskOff = false;
    $('bi-reload').hidden = false;
    busyBtn($('bi-reload'), true, 'Leyendo…');
    scanStart('bios', 'Leyendo tu BIOS…', 'bios');
    send({ cmd: 'biosGet' });
  }
  function biosAsk(b) {
    const f = b.fw, todo = b.checks.filter((c) => c.level === 'warn' || c.level === 'bad'), box = $('bi-ask'), go = $('bi-ask-go');
    if (b.setup?.available || biosAskOff || !todo.length) { box.hidden = true; return; }
    $('bi-ask-t').textContent = todo.length === 1 ? 'Hay 1 cosa que se cambia en la BIOS; abajo tienes dónde está.' : `Hay ${todo.length} cosas que se cambian en la BIOS; abajo tienes cada una y dónde está.`;
    $('bi-ask-how').textContent = f.uefi ? 'Tu placa/BIOS no está en el catálogo: solo puedo decirte dónde se cambia.'
      : 'Entra a la BIOS al encender el PC (suele ser Supr o F2) y cámbialo ahí.';
    const later = el('button', 'btn', 'Ahora no');
    later.addEventListener('click', () => { biosAskOff = true; box.hidden = true; });
    if (f.uefi) {
      const yes = el('button', 'btn primary', 'Sí, reiniciar y entrar');
      bkArm(yes, 'Sí, reiniciar y entrar', '¿Seguro? Guarda lo que tengas abierto', () => { busyBtn(yes, true, 'Reiniciando…'); send({ cmd: 'biosReboot' }); });
      go.replaceChildren(yes, later);
    } else go.replaceChildren(later);
    box.hidden = false;
  }
  function renderBios(b) {
    busyBtn($('bi-reload'), false, 'Analizar');
    if (!biosStarted) return;   // una lectura que llega sin haber entrado a la sección no pinta nada
    $('bi-fw').hidden = false; biosAsk(b);
    const f = b.fw, box = $('bi-fw'); biosLast = b;
    // la placa manda; versión, fecha y arranque van en una línea debajo; los discos, en otra más callada
    const id = el('div', 'bi-id');
    id.append(el('span', 'bi-lbl', 'Placa'), el('strong', 'bi-board', f.board || 'N/D'));
    const day = f.date ? new Date(`${f.date}T12:00:00`).toLocaleDateString(window.vigiaI18n.locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    const meta = el('p', 'bi-meta');
    meta.append(el('span', null, `BIOS ${f.version || 'N/D'}`));
    if (day) meta.append(el('span', null, day));
    meta.append(el('span', null, f.uefi ? 'UEFI' : 'Legacy (CSM)'));
    id.append(meta);
    const disks = (b.disks || []).map((d) => [d.name, biosGb(d.gb)].filter(Boolean).join(' '));
    if (disks.length) id.append(el('p', 'bi-disks', `Discos: ${disks.join(' · ')}`));
    const acts = el('div', 'bi-acts');
    if (f.supportUrl) { const s1 = el('button', 'btn btn-sm', 'Descargas de tu placa'); s1.addEventListener('click', () => send({ cmd: 'biosSupport' })); acts.append(s1); }
    if (f.uefi && $('bi-ask').hidden) {
      const r = el('button', 'btn btn-sm', 'Reiniciar y entrar a la BIOS');
      bkArm(r, 'Reiniciar y entrar a la BIOS', '¿Seguro? Guarda lo que tengas abierto', () => { busyBtn(r, true, 'Reiniciando…'); send({ cmd: 'biosReboot' }); });
      acts.append(r);
    }
    const rep = el('button', 'btn btn-sm', 'Copiar informe');
    rep.title = 'Copia lo que leyó Vigia (placa, BIOS, RAM, Secure Boot, TPM, virtualización, gráficas y discos) para pegarlo en un foro o en soporte.';
    rep.addEventListener('click', () => biosReport(rep));
    acts.append(rep);
    box.replaceChildren(id, acts);
    // Lo que ya está bien no necesita una fila cada uno: se resume en una línea que se abre si quieres leerlo.
    // Arriba queda solo lo que pide atención, que es lo que el dueño venía a mirar.
    const finding = (c) => {
      const li = el('li', `finding lv-${c.level}`);
      const body = el('div'); body.append(el('p', null, c.detail));
      if (c.how) body.append(el('p', 'src', c.how));
      li.append(el('span', 'dot'), el('strong', null, c.title), body);
      return li;
    };
    // Lo que ya sale resuelto en «Dejarla al máximo» (misma clave y también en orden) no se repite aquí abajo.
    const yaArriba = new Set((b.max || []).filter(m => m.state === 'ok').map(m => m.id));
    const checks = b.checks || [], fine = checks.filter(c => c.level === 'ok' && !yaArriba.has(c.key)), attention = checks.filter(c => c.level !== 'ok');
    $('bi-list').replaceChildren(...attention.map(finding));
    const okBox = $('bi-ok'); okBox.replaceChildren(); okBox.hidden = !fine.length; okBox.open = false;
    if (fine.length) {
      const sm = el('summary');
      sm.append(el('span', 'bi-ok-n', fine.length === 1 ? '1 comprobación está bien' : `${fine.length} comprobaciones están bien`),
        el('span', 'src', fine.map(c => c.title).join(' · ')));
      const ul = el('ul', 'findings'); ul.append(...fine.map(finding));
      okBox.append(sm, ul);
    }
    renderBiosSetup(b.setup);
    renderBiosMax(b);
    biosGpus = b.gpus || [];
  }
  // «Dejarla al máximo»: lo que da rendimiento sin overclock (perfil de la RAM, Resizable BAR, Above 4G, Memory Context
  // Restore). Cada punto dice si ya está; si la placa deja escribir, un botón los guarda todos con el diálogo de riesgos de
  // siempre; si no, la ruta para hacerlo a mano. Vigia decide qué proponer: la interfaz solo manda ids y valores recibidos.
  const BIOS_MAX_STATE = { ok: 'Ya está', todo: 'Falta', later: 'Después', unknown: 'Sin leer', opt: 'Opcional' };
  function renderBiosMax(b) {
    const box = $('bi-max'), items = b.max || [];
    box.hidden = !items.length; box.replaceChildren(); if (!items.length) return;
    const changes = items.filter(i => i.change).map(i => ({ id: i.change.id, value: i.change.value }));
    const todo = items.filter(i => i.state === 'todo'), all = items.every(i => i.state === 'ok' || i.state === 'opt');   // los opcionales no cuentan como pendientes
    // lo que queda por hacer dentro de la BIOS (con su ruta) y los opcionales de la marca
    const pending = items.filter(i => i.state !== 'ok' && i.state !== 'opt' && i.where && !i.change), opts = items.filter(i => i.state === 'opt' && i.where);
    const head = el('div', 'bi-max-h'), txt = el('div');
    const sum = el('p', 'bi-max-sum'); sum.id = 'bi-max-sum';   // junto al botón: se lee qué va a hacer antes de pulsarlo
    txt.append(el('h2', null, 'Dejarla al máximo'), el('p', 'sub', 'Lo que da rendimiento sin overclock: nada de PBO, voltajes ni frecuencias.'), sum);
    head.append(txt);
    // «Optimizar» (lo pidió el dueño, 2026-11-16): si la placa deja escribir, guarda lo propuesto con el diálogo de riesgos;
    // si no, enseña lo que falta con su ruta y ofrece reiniciar dentro de la BIOS. Sin nada que hacer, no hay botón.
    if (changes.length || pending.length || opts.length) {
      const go = el('button', 'btn primary', 'Optimizar'); go.id = 'bi-max-go';
      go.addEventListener('click', () => changes.length ? biosRiskDialog(changes, null, 'Optimizar') : biosGuideDialog(pending, opts, !!b.fw?.uefi));
      head.append(go);
    }
    box.append(head);
    // Lo que cuenta va arriba con su etiqueta; los opcionales, aparte y bajo su título: no son «lo que falta» porque
    // pueden restar estabilidad o rendimiento, y por eso tampoco se escriben nunca.
    const row = (i, tag) => {
      const li = el('li', `bi-max-${i.state}`); li.dataset.id = i.id;
      const body = el('div'); body.append(el('strong', null, i.title));
      if (!(i.state === 'ok' && i.detail === 'Activado.')) body.append(el('p', null, i.detail));   // «Ya está» ya lo dice
      if (i.where) body.append(el('p', 'src', i.where));
      if (tag) li.append(el('span', 'bi-max-tag', BIOS_MAX_STATE[i.state] || i.state));
      li.append(body); return li;
    };
    const ul = el('ul', 'bi-max-list'); ul.append(...items.filter(i => i.state !== 'opt').map(i => row(i, true)));
    box.append(ul);
    const extra = items.filter(i => i.state === 'opt');
    if (extra.length) {
      const sec = el('div', 'bi-max-opts'); sec.id = 'bi-max-opts';
      const ol = el('ul', 'bi-max-list'); ol.append(...extra.map(i => row(i, false)));
      const body = el('div'); body.append(el('p', 'sub', 'No hacen falta y pueden restar estabilidad o rendimiento. Pruébalos de uno en uno y mide antes y después.'), ol);
      sec.append(el('h3', null, 'Opcionales'), body);   // el título ocupa la columna de las etiquetas: todo lo demás sigue alineado
      box.append(sec);
    }
    sum.textContent = all && opts.length ? 'Tu BIOS ya está al máximo sin overclock. Quedan opcionales, cada uno con su riesgo: míralos en «Optimizar».'
      : all ? 'Tu BIOS ya está al máximo sin overclock. No hay nada más que cambiar.'
      : changes.length ? (changes.length === 1 ? 'Hay 1 cambio que Vigia puede guardar por ti. Se aplica al reiniciar.' : `Hay ${changes.length} cambios que Vigia puede guardar por ti. Se aplican al reiniciar.`)
      : todo.length ? 'Tu BIOS protege estos ajustes: no deja guardarlos desde Windows. Dale a «Optimizar» y te digo dónde está cada uno y te llevo a la BIOS.' : 'Lo que falta depende de otro paso o no se pudo leer: mira cada punto.';
    const risks = el('details', 'bi-max-risks'); risks.append(el('summary', null, 'Qué puede pasar'));
    const rl = el('ul');
    for (const t of ['Perfil de la RAM: si tu RAM no aguanta su perfil, el PC puede no arrancar o colgarse. Muchas placas vuelven solas a lo seguro tras 2 o 3 intentos; si no, se arregla borrando la CMOS.',
      'Resizable BAR y Above 4G: necesitan arranque UEFI. En algún juego viejo puede rendir un poco menos.',
      'Memory Context Restore: en algunas placas, con el perfil de la RAM puesto, el PC no arranca o falla. Se arregla igual, borrando la CMOS.',
      'Vigia guarda una copia antes de cambiar nada y puedes volver a como estaba desde aquí.',
      'No toca overclock (PBO, Curve Optimizer, voltajes, frecuencias): da más calor y consumo, puede volver inestable el PC y AMD no lo cubre en la garantía.']) rl.append(el('li', null, t));
    risks.append(rl); box.append(risks);
  }
  let biosLast = null;
  const biosGb = (gb) => gb ? (gb >= 1000 ? `${(gb / 1000).toFixed(1)} TB` : `${gb} GB`) : '';
  const BIOS_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const BIOS_FIND = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
  // «Solo los que se pueden cambiar» viene marcado (pedido del dueño, 2026-11-10); si lo quitas, se respeta hasta cerrar Vigia.
  let biosSetupState = null, biosSelected = new Map(), biosOnly = true;
  // Ajustes de la BIOS: cabecera con cuenta, recomendaciones para la CPU, buscador fijo arriba, un menú por fila
  // (cerrado) y, al cambiar algo, una barra abajo con «Revisar y guardar». Ocultos y sin nombre no salen.
  function renderBiosSetup(setup) {
    biosSetupState = setup; biosSelected = new Map();
    const box = $('bi-setup'); box.replaceChildren(); box.hidden = !setup;
    if (!setup) return;
    const head = el('div', 'bs-head'); head.append(el('h2', null, 'Ajustes de tu BIOS'));
    box.append(head);
    const bit = setup.bitLocker === 'on' ? 'BitLocker está activo en C: ten tu clave a mano.'
      : setup.bitLocker === 'off' ? 'BitLocker no está activo en C:.' : 'No se pudo comprobar BitLocker en C:. Comprueba si tienes la clave de recuperación.';
    const note = el('p', 'bs-note'); note.append(el('span', null, setup.message));
    if (setup.available && setup.writable) note.append(el('span', null, 'Los cambios se aplican al reiniciar.'));
    if (setup.available && !setup.writable) note.classList.add('bs-warn');
    if (setup.bitLocker === 'off') note.append(el('span', null, bit));
    box.append(note);
    for (const text of setup.guidance || []) box.append(el('p', 'bs-note', text));
    if (setup.bitLocker !== 'off') box.append(el('p', 'bs-warn bios-warning', bit));
    if (!setup.available) return;
    const shown = (setup.settings || []).filter(r => r.data.visible !== 'no' && (r.data.name || '').trim());
    const changeable = shown.filter(r => r.editable && setup.writable && r.data.visible === 'si');
    // sin escritura no hay «0 se pueden cambiar desde aquí»: en esa placa se cambian dentro de la BIOS
    head.append(el('p', 'bios-count', !setup.writable ? `${shown.length} ajustes leídos · se cambian dentro de la BIOS`
      : changeable.length === 1 ? `${shown.length} ajustes · 1 se puede cambiar desde aquí`
      : `${shown.length} ajustes · ${changeable.length} se pueden cambiar desde aquí`));
    const choice = (r, v) => { const c = r.choices.find(x => x.value === v); return c ? c.text : String(v); };
    // recomendaciones arriba: qué, de qué a qué y por qué; un solo botón para revisarlas todas
    const recommended = (setup.settings || []).filter(r => r.recommended != null);
    if (recommended.length) {
      const recBox = el('section', 'bs-recs'); recBox.id = 'bi-setup-recs';
      const rh = el('div', 'bs-recs-h'); rh.append(el('h3', null, 'Recomendado para tu CPU'));
      const rec = el('button', 'btn btn-sm primary', 'Revisar recomendaciones'); rec.id = 'bi-setup-recommend';
      rec.disabled = !recommended.some(r => r.editable && setup.writable);
      rec.addEventListener('click', () => biosRiskDialog(recommended.filter(r => r.editable && setup.writable).map(r => ({ id: r.id, value: r.recommended }))));
      rh.append(rec); recBox.append(rh);
      const ul = el('ul', 'bs-rec-list');
      for (const r of recommended) {
        const li = el('li'), what = el('div', 'bs-rec-what'), to = el('p', 'bs-change');
        to.append(el('span', 'bs-from', r.current), el('span', 'bs-arrow', '→'), el('span', 'bs-to', choice(r, r.recommended)));
        what.append(el('strong', null, r.data.name), to);
        const why = el('div', 'bs-rec-why'); why.append(el('p', null, r.why || ''));
        if (r.risk) why.append(el('p', 'bs-risk', r.risk));
        li.append(what, why); ul.append(li);
      }
      recBox.append(ul); box.append(recBox);
    }
    // buscador y filtro: se quedan arriba al bajar por la lista
    const tools = el('div', 'bs-tools'), find = el('label', 'bs-find');
    find.insertAdjacentHTML('afterbegin', BIOS_FIND);
    const search = el('input', 'input'); search.type = 'search'; search.id = 'bi-setup-search';
    search.placeholder = 'Buscar ajustes de BIOS'; search.setAttribute('aria-label', 'Buscar ajustes de BIOS'); find.append(search);
    const onlyBox = el('label', 'bios-only'), only = el('input'); only.type = 'checkbox'; only.id = 'bi-setup-only';
    only.checked = biosOnly && changeable.length > 0;   // sin nada cambiable, marcarlo vaciaría la lista
    onlyBox.append(only, el('span', 'bs-switch'), el('span', null, 'Solo los que se pueden cambiar'));
    const found = el('span', 'bs-found'); found.setAttribute('aria-live', 'polite');
    tools.append(find, ...(changeable.length ? [onlyBox] : []), found); box.append(tools);   // sin nada cambiable, la casilla solo estorba
    // barra de cambios pendientes (abajo, fija): sale solo cuando eliges algo
    const bar = el('div', 'bs-bar'); bar.id = 'bi-setup-bar'; bar.hidden = true;
    const barT = el('p', 'bs-bar-t'), clear = el('button', 'btn btn-sm', 'Quitar cambios'), preview = el('button', 'btn btn-sm primary', 'Revisar y guardar');
    preview.id = 'bi-setup-review'; preview.disabled = true;
    preview.addEventListener('click', () => biosRiskDialog([...biosSelected].map(([id, value]) => ({ id, value }))));
    const bacts = el('div', 'bs-bar-a'); bacts.append(clear, preview); bar.append(barT, bacts);
    const selects = [];
    const syncBar = () => {
      const n = biosSelected.size;
      bar.hidden = !n; preview.disabled = !n;
      barT.textContent = n === 1 ? '1 cambio sin guardar · se aplica al reiniciar' : `${n} cambios sin guardar · se aplican al reiniciar`;
    };
    clear.addEventListener('click', () => {
      for (const { select, row, item } of selects) { select.value = String(row.data.current); item.classList.remove('is-changed'); }
      biosSelected.clear(); syncBar();
    });
    const menus = el('div', 'bs-menus'); box.append(menus);
    const groups = new Map(), containers = [], unknownKey = 'Visibilidad desconocida';
    // menús con cosas cambiables primero (más cambiables, más arriba); los de solo lectura y los dudosos al final
    const canBy = new Map();
    for (const r of changeable) canBy.set(r.data.form, (canBy.get(r.data.form) || 0) + 1);
    const known = shown.filter(r => r.data.visible === 'si');
    const formOrder = [...new Set(known.map(r => r.data.form))].sort((a, b) => (canBy.get(b) || 0) - (canBy.get(a) || 0));
    const ordered = [...formOrder.flatMap(f => known.filter(r => r.data.form === f)), ...shown.filter(r => r.data.visible !== 'si')];
    for (const row of ordered) {
      const unknown = row.data.visible !== 'si';
      const key = unknown ? unknownKey : row.data.form;
      if (!groups.has(key)) {
        const details = el('details', `bios-form${unknown ? ' bs-unknown' : ''}`), summary = el('summary');
        summary.append(el('span', 'bs-menu', unknown ? 'Visibilidad desconocida · solo lectura' : key), el('span', 'bios-form-n', ''), el('span', 'bs-can', ''));
        if (!unknown && !canBy.get(key)) details.classList.add('bs-ro');
        details.append(summary, el('div', 'bs-rows'));
        groups.set(key, details); menus.append(details);
      }
      const item = el('div', 'bios-setting'); item.dataset.biosId = row.id;
      const info = el('div', 'bs-info'); info.append(el('strong', null, row.data.name));
      if (row.data.help && row.data.help.trim() !== row.data.name.trim()) {
        const h = el('p', 'bs-help', row.data.help); h.title = row.data.help;
        h.addEventListener('click', () => h.classList.toggle('is-open')); info.append(h);   // la ayuda larga se abre al tocarla
      }
      if (row.recommended != null) info.append(el('p', 'bios-recommendation', `Recomendado: ${choice(row, row.recommended)}`));
      else if (row.risk) info.append(el('p', 'bs-risk', row.risk));   // ajustes sin recomendación: su aviso, a la vista
      const val = el('div', 'bs-val');
      if (row.editable && setup.writable && !unknown) {
        const select = el('select', 'input'); select.setAttribute('aria-label', row.data.name);
        for (const c of row.choices) { const option = el('option', null, c.text); option.value = String(c.value); option.disabled = !c.allowed; select.append(option); }
        select.value = String(row.data.current);
        select.addEventListener('change', () => {
          const value = Number(select.value);
          if (value === row.data.current) biosSelected.delete(row.id); else biosSelected.set(row.id, value);
          item.classList.toggle('is-changed', biosSelected.has(row.id)); syncBar();
        });
        selects.push({ select, row, item });
        val.append(select);
      } else {
        // misma caja que un menú, pero apagada: candado + valor y, a la derecha, el motivo corto
        const ro = el('div', 'bs-ro-box'), now = el('span', 'bs-now'); now.insertAdjacentHTML('afterbegin', BIOS_LOCK); now.append(el('span', null, row.current));
        // motivo corto a la vista; la frase completa al pasar el ratón
        const reason = unknown ? 'Visibilidad desconocida: solo lectura.' : (row.reason || 'Escritura bloqueada por falta de coherencia.');
        const short = unknown || /visibilidad/i.test(reason) ? 'Sin confirmar' : /protecci/i.test(reason) ? 'Protegido' : /^Solo lectura/i.test(reason) ? 'Solo lectura' : 'Bloqueado';
        const why = el('p', 'src bios-readonly', short); why.title = reason; why.setAttribute('aria-label', reason);
        ro.append(now, why); val.append(ro);
      }
      if (row.default && row.default !== row.current) val.append(el('p', 'bs-def', `De fábrica: ${row.default}`));
      item.append(info, val);
      item.dataset.changeable = changeable.includes(row) ? '1' : '0';
      groups.get(key).querySelector('.bs-rows').append(item);
      containers.push({ item, text: `${row.data.name} ${row.data.help} ${row.data.form}`.toLocaleLowerCase() });
    }
    const filter = () => {
      const q = search.value.trim().toLocaleLowerCase();
      let total = 0;
      for (const { item, text } of containers) { item.hidden = !text.includes(q) || (only.checked && item.dataset.changeable !== '1'); if (!item.hidden) total++; }
      for (const details of groups.values()) {
        const visible = [...details.querySelectorAll('.bios-setting')].filter(e => !e.hidden).length;
        details.hidden = !visible; details.open = !!q && !details.hidden;
        details.querySelector('.bios-form-n').textContent = visible === 1 ? '1 ajuste' : `${visible} ajustes`;
        const can = [...details.querySelectorAll('.bios-setting')].filter(e => !e.hidden && e.dataset.changeable === '1').length;
        const cs = details.querySelector('.bs-can'); if (cs) cs.textContent = can ? (can === 1 ? '1 cambiable' : `${can} cambiables`) : '';
      }
      found.textContent = q || only.checked ? (total === 1 ? '1 ajuste' : `${total} ajustes`) : '';
      if (!total) found.textContent = 'Ninguno coincide';
    };
    search.addEventListener('input', filter); only.addEventListener('change', () => { if (changeable.length) biosOnly = only.checked; filter(); }); filter();
    if ((setup.backups || []).length) {
      const copies = el('details', 'bios-form bs-copies'), cs = el('summary');
      cs.append(el('span', 'bs-menu', 'Copias de BIOS'), el('span', 'bios-form-n', setup.backups.length === 1 ? '1 copia' : `${setup.backups.length} copias`));
      const rows = el('div', 'bs-rows'); copies.append(cs, rows);
      for (const backup of setup.backups) {
        const undo = el('button', 'btn btn-sm', 'Volver a como estaba'); undo.addEventListener('click', () => biosRiskDialog([], backup));
        const line = el('div', 'bios-setting'), info = el('div', 'bs-info');
        info.append(el('strong', null, backup.date), el('p', 'bs-help', backup.changes.map(c => c.name).join(' · ')));
        const val = el('div', 'bs-val'); val.append(undo); line.append(info, val); rows.append(line);
      }
      box.append(copies);
    }
    box.append(bar);
    // Placa que no deja guardar desde Windows: ninguno de estos ajustes se puede cambiar aquí, así que no se comen la
    // pantalla. Lo accionable («Dejarla al máximo») queda arriba y todo el explorador se repliega tras una línea.
    // No se tira nada: se abre y está igual, con su buscador y sus menús.
    if (!setup.writable) {
      bar.remove();
      const det = el('details', 'bs-explore'); det.id = 'bi-setup-explore';
      const sm = el('summary');
      sm.append(el('span', 'bs-menu', shown.length === 1 ? 'Ver el ajuste que leí de tu BIOS' : `Ver los ${shown.length} ajustes que leí de tu BIOS`),
        el('span', 'src', 'solo lectura · se cambian dentro de la BIOS'));
      det.append(sm, ...[...box.childNodes]);
      box.replaceChildren(det);
    }
  }
  // «Optimizar» en una placa que no deja escribir: no cambia nada, solo junta lo que falta con su ruta y lleva a la BIOS.
  function biosGuideDialog(pending, opts, uefi) {
    document.getElementById('bi-guide-dialog')?.remove();
    const d = el('dialog', 'bios-dialog'); d.classList.add('bi-guide'); d.id = 'bi-guide-dialog';
    d.append(el('h2', null, 'Optimizar'), el('p', null, 'Vigia no puede guardar estos ajustes desde Windows en tu placa: se cambian dentro de la BIOS. Aquí tienes cada uno y dónde está.'));
    const part = (title, list) => {
      if (!list.length) return;
      d.append(el('h3', null, title));
      const ul = el('ul');
      for (const i of list) { const li = el('li'); li.append(el('strong', null, i.title), el('p', null, i.detail), el('p', 'src', i.where)); ul.append(li); }
      d.append(ul);
    };
    part('Lo que falta', pending); part('Opcional: pruébalos de uno en uno', opts);
    const actions = el('div', 'ds-act'), close = el('button', 'btn', 'Cerrar');
    close.addEventListener('click', () => { d.close(); d.remove(); });
    d.addEventListener('cancel', () => d.remove());
    actions.append(close);
    if (uefi) {
      d.append(el('p', 'bios-warning', 'Antes de entrar, hazle una foto a esta lista: dentro de la BIOS no la vas a tener delante.'));
      const r = el('button', 'btn primary', 'Reiniciar y entrar a la BIOS'); r.id = 'bi-guide-go';
      bkArm(r, 'Reiniciar y entrar a la BIOS', '¿Seguro? Guarda lo que tengas abierto', () => { busyBtn(r, true, 'Reiniciando…'); send({ cmd: 'biosReboot' }); });
      actions.append(r);
    }
    d.append(actions); document.body.append(d); d.showModal();
  }
  function biosRiskDialog(changes, backup = null, title = null) {
    const setup = biosSetupState; if (!setup || (!backup && !changes.length)) return;
    const dialog = el('dialog', 'bios-dialog'); dialog.id = 'bi-risk-dialog';
    dialog.append(el('h2', null, backup ? 'Volver a como estaba' : title || 'Revisar cambios de BIOS'));
    const list = el('ul'); list.id = 'bi-risk-list';
    if (backup) for (const d of backup.changes) {
      const row = setup.settings.find(r => r.id === d.id);
      const label = v => row?.choices.find(c => c.value === v)?.text ?? String(v);
      list.append(el('li', null, `${d.name}: ${row?.current ?? label(d.after)} → ${label(d.before)}`));
    } else for (const change of changes) {
      const row = setup.settings.find(r => r.id === change.id); if (!row) continue;
      const li = el('li', null, `${row.data.name}: ${row.current} → ${row.choices.find(c => c.value === change.value)?.text ?? change.value}`);
      if (row.risk) li.append(el('small', 'bs-risk', row.risk));
      list.append(li);
    }
    dialog.append(list, el('p', null, setup.risks), el('p', null, 'Se aplica en el próximo reinicio.'));
    if (setup.bitLocker !== 'off') dialog.append(el('p', 'bios-warning', setup.bitLocker === 'on' ? 'BitLocker está activo en C: ten tu clave a mano.' : 'No se pudo comprobar BitLocker en C:. Comprueba si tienes la clave de recuperación.'));
    const label = el('label'), consent = el('input'); consent.type = 'checkbox'; consent.id = 'bi-risk-check';
    label.append(consent, document.createTextNode(' Entiendo los riesgos')); dialog.append(label);
    const actions = el('div', 'ds-act'), cancel = el('button', 'btn', 'Cancelar'), apply = el('button', 'btn primary', 'Guardar para el próximo reinicio');
    apply.id = 'bi-risk-apply'; apply.disabled = true;
    consent.addEventListener('change', () => { apply.disabled = !consent.checked; });
    cancel.addEventListener('click', () => { dialog.close(); dialog.remove(); });
    dialog.addEventListener('cancel', () => dialog.remove());
    apply.addEventListener('click', () => {
      if (!consent.checked) return;
      send(backup ? { cmd: 'biosUndo', backup: backup.id, understood: true } : { cmd: 'biosApply', token: setup.token, changes, understood: true });
      dialog.close(); dialog.remove();
      if ($('bi-setup-review')) $('bi-setup-review').disabled = true;
      if ($('bi-setup-bar')) $('bi-setup-bar').hidden = true;
      if ($('bi-max-go')) busyBtn($('bi-max-go'), true, 'Guardando…');
      $('bi-setup-result').replaceChildren(el('p', null, 'Guardando cambios de BIOS…'));
    });
    actions.append(cancel, apply); dialog.append(actions); document.body.append(dialog); dialog.showModal();
  }
  // Tras guardar en la BIOS: pregunta si reiniciar ya (Windows avisa y da 20 s para cancelar) o dejarlo para luego.
  // «Más tarde» no hace nada: el cambio queda guardado y se aplica en el próximo reinicio que haga el usuario.
  let biosRebootAsked = false;
  function biosSetupDone(result) {
    const box = $('bi-setup-result'); box.replaceChildren(el('p', result.ok ? 'result' : 'result bad', result.message));
    if (result.ok) {
      const restart = el('button', 'btn btn-sm', 'Reiniciar ahora'); restart.id = 'bi-setup-restart';
      bkArm(restart, 'Reiniciar ahora', '¿Seguro? Guarda lo que tengas abierto', () => biosRebootNow()); box.append(restart);
      biosRebootDialog();
    }
    send({ cmd: 'biosGet' });
  }
  function biosRebootNow() { biosRebootAsked = true; send({ cmd: 'rebootNow', why: 'bios' }); }
  function biosRebootDialog() {
    $('bi-reboot-dialog')?.remove();
    const d = el('dialog', 'bios-dialog'); d.classList.add('bios-reboot'); d.id = 'bi-reboot-dialog';
    d.insertAdjacentHTML('afterbegin', biosChipSvg(true));
    d.append(el('h2', null, 'Cambios guardados en tu BIOS'),
      el('p', null, 'Se notan cuando reinicies el PC. ¿Quieres reiniciar ahora?'),
      el('p', 'bs-note', 'Guarda lo que tengas abierto. Windows te avisa y tienes 20 segundos para cancelar.'));
    const acts = el('div', 'ds-act'), later = el('button', 'btn', 'Más tarde'), now = el('button', 'btn primary', 'Reiniciar ahora');
    later.id = 'bi-reboot-later'; now.id = 'bi-reboot-now';
    later.addEventListener('click', () => { d.close(); d.remove(); $('bi-setup-result').querySelector('p').textContent = 'Guardado. Se aplica la próxima vez que reinicies.'; });
    now.addEventListener('click', () => { d.close(); d.remove(); biosRebootNow(); });
    d.addEventListener('cancel', () => d.remove());
    acts.append(later, now); d.append(acts); document.body.append(d); d.showModal(); later.focus();
  }
  // estado del reinicio pedido desde BIOS: cuenta atrás con «Cancelar» (shutdown /a)
  function biosRebootState(p) {
    if (!biosRebootAsked) return;
    const box = $('bi-setup-result');
    if (p.on) {
      const c = el('button', 'btn btn-sm', 'Cancelar reinicio'); c.id = 'bi-reboot-cancel';
      c.addEventListener('click', () => send({ cmd: 'rebootCancel' }));
      box.replaceChildren(el('p', 'result', 'Reiniciando en 20 segundos para aplicar los cambios de la BIOS…'), c);
    } else {
      biosRebootAsked = false;
      const restart = el('button', 'btn btn-sm', 'Reiniciar ahora'); restart.id = 'bi-setup-restart';
      bkArm(restart, 'Reiniciar ahora', '¿Seguro? Guarda lo que tengas abierto', () => biosRebootNow());
      box.replaceChildren(el('p', 'result', 'Reinicio cancelado. Los cambios siguen guardados y se aplican la próxima vez que reinicies.'), restart);
    }
  }
  // Los drivers viven solo en su sección (Drivers); la BIOS guarda las gráficas solo para el informe en texto.
  let biosGpus = [];
  $('hp-wu').addEventListener('click', () => send({ cmd: 'sugOpen', key: 'wu-drivers' }));
  // Drivers: al entrar se compara solo con la web de NVIDIA y AMD (drvCheck: solo pregunta la versión, no baja nada) y se
  // vuelve a comparar si la última vez fue hace más de 30 min. Instalar: lista previa → descarga → firma de la marca →
  // punto de restauración → instalador oficial. La interfaz manda solo el id, nunca una URL.
  let drv = null, drvRun = null, drvMode = null;   // drvRun: id del driver en curso; drvMode: lo que eligió el usuario (NVIDIA)
// los que Vigia instala sin pantallas que el usuario tenga que pulsar (igual que Drivers.Quiet en C#)
const drvQuiet = (id) => id === 'nvidia-gpu' || id === 'amd-gpu' || id === 'amd-chipset';
  let drvBusy = false, drvAt = 0, drvT0 = 0, drvHold = null, drvFail = false, drvListWait = false;
  const DRV_FRESH = 30 * 60 * 1000, DRV_MIN = 1600;   // la animación se ve al menos 1,6 s aunque la web conteste antes
  const DRV_STATE = { new: 'Hay una más nueva', ok: 'Al día', unknown: 'Sin comparar', checking: 'Comprobando…' };
  const drvDay = (d) => d ? new Date(`${d}T12:00:00`).toLocaleDateString(window.vigiaI18n.locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const drvBrand = (b) => b === 'nvidia' ? 'NVIDIA' : 'AMD';
  // Logo de la marca de cada pieza (wwwroot/marcas, trazado vectorial CC0 de simple-icons): solo para identificarla.
  function drvLogo(brand) {
    if (brand !== 'nvidia' && brand !== 'amd') return null;
    const img = el('img', `dv-logo dv-logo-${brand}`); img.src = `marcas/${brand}.svg`; img.alt = ''; img.setAttribute('aria-hidden', 'true');
    return img;
  }
  let drvDoneMsg = null;   // «Actualizado: ahora tienes…» sigue visible después de releer la lista
  // Panel de arriba: mientras compara, la animación de la gráfica; al terminar, una sola frase con el resultado.
  function drvSum() {
    const sum = $('dv-sum'), art = $('dv-sum-art'), bar = $('dv-sum-bar'), title = $('dv-sum-title'), sub = $('dv-result');
    const items = drv?.items || [];
    if (drvBusy) {
      sum.dataset.tone = 'busy';
      if (!art.firstChild) art.innerHTML = drvCardSvg();
      bar.hidden = false; title.textContent = 'Comprobando con NVIDIA y AMD…';
      sub.textContent = '';
      return;
    }
    art.replaceChildren(); bar.hidden = true;
    if (drvFail) { sum.dataset.tone = 'bad'; title.textContent = 'No se pudo comprobar'; sub.textContent = 'Revisa la conexión y pulsa «Comprobar de nuevo».'; return; }
    if (!drv) { sum.dataset.tone = 'busy'; title.textContent = 'Leyendo tus drivers…'; sub.textContent = ''; return; }
    if (!items.length) { sum.dataset.tone = 'none'; title.textContent = 'Nada que comparar'; sub.textContent = 'No hay gráfica NVIDIA o AMD ni chipset de AMD en este PC.'; return; }
    const n = items.filter((it) => it.state === 'new').length, unk = items.some((it) => it.state === 'unknown');
    sum.dataset.tone = n ? 'new' : unk ? 'none' : 'ok';
    title.textContent = n === 1 ? 'Hay 1 actualización disponible' : n ? `Hay ${n} actualizaciones disponibles` : unk ? 'Lo que se pudo comparar está al día' : 'Todo al día';
    sub.textContent = drv.checked ? `Comprobado a las ${drv.checkedAt}.` : '';
  }
  function renderDrivers(v) {
    drv = v; const list = $('dv-list'); list.replaceChildren();
    const chk = $('dv-check'); chk.hidden = !v.checked && !drvFail;   // la primera vez compara solo: no hay nada que pulsar
    chk.textContent = 'Comprobar de nuevo';   // mientras compara, el panel ya lo dice: el botón solo se apaga
    chk.disabled = drvBusy || !!drvRun;
    $('view-drivers').toggleAttribute('aria-busy', drvBusy);
    drvSum();
    list.hidden = !v.items.length;
    // lo que tiene actualización va primero; lo que está al día después
    const order = (it) => (it.state === 'new' ? 0 : it.state === 'unknown' ? 2 : 1);
    for (const it of [...v.items].sort((a, b) => order(a) - order(b))) {
      const st = drvBusy && it.state !== 'unknown' ? 'checking' : it.state;
      const li = el('li', `dv-item dv-${st}`); li.id = `dv-${it.id}`;
      const id = el('div', 'dv-id'), title = el('div', 'dv-name');
      title.append(el('strong', null, it.name), el('span', 'dv-brand', `${drvBrand(it.brand)} · ${it.kind === 'chipset' ? 'Chipset' : 'Gráfica'}`));
      const logo = drvLogo(it.brand); if (logo) id.append(logo); id.append(title);
      const col = (cls, k, val) => { const d = el('div', 'bi-kv'); d.classList.add(cls); d.append(el('span', null, k)); d.append(val); return d; };
      const mine = el('b', null, [it.installed ?? (it.kind === 'chipset' ? 'Drivers de Windows' : null), drvDay(it.installedDate)].filter(Boolean).join(' · ') || 'Sin dato');
      let pub;
      if (st === 'checking') { pub = el('b', 'dv-skel'); pub.setAttribute('aria-hidden', 'true'); }
      else pub = el('b', null, v.checked ? ([it.latest, drvDay(it.latestDate)].filter(Boolean).join(' · ') || 'Sin dato') : '—');
      const side = el('div', 'dv-side');
      // con botón «Actualizar» la etiqueta «Hay una más nueva» sobra: el botón y la versión resaltada ya lo dicen
      const hasGo = it.canInstall && st === 'new';
      if (DRV_STATE[st] && st !== 'checking' && !hasGo) side.append(el('span', `dv-badge dv-b-${st}`, DRV_STATE[st]));
      // todo desde aquí: actualizar sin salir de Vigia; la web de la marca solo si no se pudo comparar
      if (it.canInstall && st === 'new') {
        const b = el('button', 'btn primary dv-go', 'Actualizar'); b.id = `dv-go-${it.id}`;
        if (it.latest) b.setAttribute('aria-label', `Actualizar a ${it.latest}`); b.disabled = !!drvRun;
        b.addEventListener('click', () => drvAsk(it)); side.append(b);
      } else if (st === 'unknown') {
        const web = el('button', 'btn', `Abrir la web de ${drvBrand(it.brand)}`);
        web.addEventListener('click', () => send({ cmd: 'sugOpen', key: `gpu-${it.brand}` })); side.append(web);
      }
      const prog = el('div', 'dv-prog'); prog.id = `dv-prog-${it.id}`; prog.hidden = true;
      li.append(id, col('dv-mine', 'Tienes', mine), col('dv-pub', `Publicado por ${drvBrand(it.brand)}`, pub), side);
      if (it.note && st !== 'checking') li.append(el('p', 'dv-note', it.note));
      li.append(prog);
      list.append(li);
    }
    if (drvDoneMsg) { drvShow(drvDoneMsg.id, drvDoneMsg.text, null, false); drvDoneMsg = null; }
  }
  // Compara con la web de la marca. Al entrar va sola; «Comprobar de nuevo» la repite.
  function drvStart() {
    if (drvBusy || drvRun) return;
    drvBusy = true; drvFail = false; drvT0 = performance.now(); clearTimeout(drvHold);
    if (drv) renderDrivers(drv); else { drvSum(); $('view-drivers').setAttribute('aria-busy', 'true'); }
    send({ cmd: 'drvCheck' });
  }
  function drvIn(v) {
    // la primera respuesta al entrar es lo instalado (drvList, sin red), aunque traiga una comparación anterior
    if (drvListWait) { drvListWait = false; renderDrivers(v); return; }
    if (!(drvBusy && v.checked)) { renderDrivers(v); return; }   // lo instalado (drvList): se pinta ya, «Comprobando…»
    clearTimeout(drvHold);
    drvHold = setTimeout(() => { drvBusy = false; drvAt = Date.now(); renderDrivers(v); }, Math.max(0, DRV_MIN - (performance.now() - drvT0)));
  }
  function drvError() {
    if (!drvBusy) return;
    clearTimeout(drvHold); drvBusy = false; drvFail = true;
    if (drv) renderDrivers(drv); else drvSum();
  }
  function drvEnter() {
    if (!drv) { drvListWait = true; send({ cmd: 'drvList' }); }
    if (!drvBusy && !drvRun && Date.now() - drvAt > DRV_FRESH) drvStart();
  }
  function drvAsk(it) {
    const brand = drvBrand(it.brand), pub = it.brand === 'nvidia' ? 'NVIDIA Corporation' : 'Advanced Micro Devices';
    const dialog = el('dialog', 'bios-dialog'); dialog.id = 'dv-dialog';
    dialog.append(el('h2', null, `Instalar ${it.name} ${it.latest}`), el('p', null, 'Esto es lo que hará Vigia, en este orden:'));
    const steps = el('ol', 'dv-steps'); steps.id = 'dv-steps';
    steps.append(
      el('li', null, it.size ? `Descargar el instalador de la web de ${brand} (${it.size}).` : `Descargar el instalador de la web de ${brand}.`),
      el('li', null, `Comprobar que viene firmado por ${pub}. Si no, lo borra y no sigue.`),
      el('li', null, 'Crear un punto de restauración de Windows para poder volver atrás. Windows te pide permiso.'),
      el('li', null, drvQuiet(it.id)
        ? 'Instalarlo por detrás, sin pantallas que tengas que pulsar: ni la carpeta donde se descomprime ni los pasos del instalador. Vigia te avisa aquí con la versión que quedó.'
        : 'Abrir el instalador oficial (Windows te vuelve a pedir permiso) y avisarte aquí cuando termine, con la versión que quedó.'));
    dialog.append(steps);
    if (it.id === 'amd-gpu') dialog.append(el('p', null, 'La herramienta oficial de AMD detecta tu gráfica y descarga el driver que le toca (cerca de 1 GB). Dentro puedes elegir la versión recomendada.'));
    if (it.kind === 'gpu') dialog.append(el('p', 'bios-warning', 'Cierra tus juegos antes: la pantalla se apaga unos segundos mientras se instala. Puede pedir reiniciar.'));
    else dialog.append(el('p', 'bios-warning', 'Puede pedir reiniciar al terminar.'));
    // En la gráfica de AMD no hay elección que ofrecer: AMD no deja elegir «solo el driver» por línea de comandos,
    // así que se dice lo que entra en vez de prometer una opción que no se puede cumplir.
    if (it.id === 'amd-gpu') dialog.append(el('p', 'dv-pick-n', 'Entra lo que AMD instala por defecto: el driver y AMD Software: Adrenalin Edition.'));
    // Lo único que se pregunta de NVIDIA: con la NVIDIA App o solo el driver. Todo lo demás lo decide Vigia.
    if (it.id === 'nvidia-gpu') {
      const pick = el('div', 'dv-pick');
      pick.append(el('p', 'dv-pick-q', '¿Qué instalamos?'));
      for (const [val, label, note] of [
        ['app', 'El driver y la NVIDIA App', 'Como lo trae NVIDIA: su panel para ajustes, grabación y actualizaciones.'],
        ['driver', 'Solo el driver', 'La gráfica va igual. Sin la App no tienes su panel ni su grabación, y arranca una cosa menos con el PC.'],
      ]) {
        const lab = el('label', 'dv-pick-o'), r = el('input');
        r.type = 'radio'; r.name = 'dv-mode'; r.value = val; r.checked = val === 'app';
        lab.append(r, el('span', 'dv-pick-t', label), el('span', 'dv-pick-n', note));
        pick.append(lab);
      }
      dialog.append(pick);
    }
    const actions = el('div', 'ds-act'), cancel = el('button', 'btn', 'Cancelar'), go = el('button', 'btn primary', 'Actualizar');
    go.id = 'dv-dialog-go';
    cancel.addEventListener('click', () => { dialog.close(); dialog.remove(); });
    dialog.addEventListener('cancel', () => dialog.remove());
    go.addEventListener('click', () => {
      drvMode = it.id === 'nvidia-gpu' ? (dialog.querySelector('input[name="dv-mode"]:checked')?.value ?? 'app') : null;
      dialog.close(); dialog.remove(); drvRun = it.id; $('dv-check').disabled = true;
      document.querySelectorAll('[id^="dv-go-"]').forEach((b) => { b.disabled = true; });
      drvShow(it.id, 'Descargando…', 0, true); send({ cmd: 'drvGet', id: it.id });
    });
    actions.append(cancel, go); dialog.append(actions); document.body.append(dialog); dialog.showModal();
  }
  // text: una frase o varias (cada una con su traducción; no se pegan)
  function drvShow(id, text, pct, cancelable, bad) {
    const box = $(`dv-prog-${id}`); if (!box) return;
    box.hidden = false; box.replaceChildren();
    if (pct != null) { const m = el('div', 'meter dv-meter'), i = el('i'); i.style.width = `${Math.max(0, Math.min(100, pct))}%`; m.append(i); box.append(m); }
    for (const t of [].concat(text)) box.append(el('p', bad ? 'dv-msg bad' : 'dv-msg', t));
    if (cancelable) { const c = el('button', 'btn', 'Cancelar'); c.addEventListener('click', () => send({ cmd: 'drvCancel' })); box.append(c); }
  }
  function drvEnd(id, text, bad) {
    drvShow(id, text, null, false, bad); drvRun = null;
    document.querySelectorAll('[id^="dv-go-"]').forEach((b) => { b.disabled = false; });
    $('dv-check').disabled = drvBusy;
  }
  function drvProgress(p) {
    if (p.stage === 'download') {
      const mb = (n) => (n / 1048576).toFixed(0);
      drvShow(p.id, `Descargando… ${mb(p.done)} de ${mb(p.total)} MB`, p.total ? (p.done * 100) / p.total : 0, true);
    } else if (p.stage === 'verify') drvShow(p.id, p.message, null, false);
    else if (p.stage === 'ready') { drvShow(p.id, [p.message, 'Creando punto de restauración…'], null, false); send({ cmd: 'drvRestorePoint', id: p.id }); }
    else if (p.stage === 'launched') {   // mientras el instalador está abierto no se empieza otro
      drvRun = p.id; $('dv-check').disabled = true; document.querySelectorAll('[id^="dv-go-"]').forEach((b) => { b.disabled = true; });
      drvShow(p.id, p.message, null, false);
    }
    else if (p.stage === 'done') { drvEnd(p.id, p.message, !p.ok); if (p.ok) { drvDoneMsg = { id: p.id, text: p.message }; send({ cmd: 'drvList' }); } }
    else drvEnd(p.id, p.message, true);
  }
  function drvRp(r) {
    if (r.ok) {
      const next = drvQuiet(r.id) ? 'Punto de restauración creado. Instalando…' : 'Punto de restauración creado. Abriendo el instalador…';
      drvShow(r.id, r.enabled ? ['Protección del sistema activada en C:.', next] : next, null, false);   // si estaba apagada, Vigia la activó sola
      send(drvMode ? { cmd: 'drvLaunch', id: r.id, mode: drvMode } : { cmd: 'drvLaunch', id: r.id });
    }
    else drvEnd(r.id, [r.message || 'No se pudo crear el punto de restauración.', 'Sin punto de restauración no se instala.'], true);
  }
  $('dv-check').addEventListener('click', drvStart);
  // Informe en texto: se arma con lo que ya está en pantalla (ya traducido), sin leer nada más.
  async function biosReport(btn) {
    const tr = (s) => window.vigiaI18n.t(s);
    const lines = [`Vigia · ${tr('Informe de BIOS y hardware')} · ${new Date().toLocaleString(window.vigiaI18n.locale())}`, ''];
    // el informe sale de lo leído (no del dibujo de la pantalla), con el mismo texto de siempre
    const f = biosLast?.fw || {};
    const day = f.date ? new Date(`${f.date}T12:00:00`).toLocaleDateString(window.vigiaI18n.locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '';
    lines.push(`${tr('Placa')}: ${f.board || 'N/D'}`, `BIOS: ${f.version || 'N/D'}${day ? ` · ${day}` : ''}`, `${tr('Arranque')}: ${f.uefi ? 'UEFI' : 'Legacy (CSM)'}`);
    for (const d of biosLast?.disks || []) lines.push(`${tr('Disco')}: ${[d.name, `${d.bus} ${d.media}`.trim(), biosGb(d.gb)].filter(Boolean).join(' · ')}`);
    lines.push('');
    const mark = { ok: '[OK]', warn: '[!]', bad: '[X]', info: '[i]' };
    for (const li of $('bi-list').children) {
      const lv = (li.className.match(/lv-(\w+)/) || [])[1];
      lines.push(`${mark[lv] || '[-]'} ${li.querySelector('strong')?.textContent || ''}: ${[...li.querySelectorAll('div > p')].map((p) => p.textContent).join(' ')}`);
    }
    if (biosGpus.length) {
      lines.push('', 'Drivers');
      for (const g of biosGpus) lines.push(`${g.name || tr('Gráfica')}: ${g.driver || 'N/D'}${g.date ? ' · ' + drvDay(g.date) : ''}`);
    }
    try { await navigator.clipboard.writeText(lines.join('\r\n')); $('bi-result').textContent = tr('Informe copiado. Pégalo donde quieras.'); }
    catch { $('bi-result').textContent = tr('No se pudo copiar el informe.'); }
    btn.blur();
  }
  $('bi-reload').addEventListener('click', () => { busyBtn($('bi-reload'), true, 'Leyendo…'); send({ cmd: 'biosGet' }); });

  // ---------- Equipo: procesador, placa, memoria, SPD, gráfica y velocidad (solo lectura; la velocidad, solo al pulsar) ----------
  let hw = null, hwTab = 'cpu', hwBench = { running: false, error: null };
  const ND = 'N/D';
  const hwKv = (rows) => {
    const dl = el('dl');
    for (const [k, v] of rows) dl.append(el('dt', null, k), el('dd', null, v == null || v === '' ? ND : String(v)));
    return dl;
  };
  const hwCard = (title, rows, wide) => { const c = el('div', `gm-tbl${wide ? ' hw-wide' : ''}`); c.append(el('h3', null, title), hwKv(rows)); return c; };
  const hwKb = (kb) => (kb >= 1024 ? `${+(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
  const CACHE_KIND = { datos: 'datos', instrucciones: 'instrucciones', unificada: 'unificada' };
  const hwTimings = (p) => [p.cl, p.trcd, p.trp, p.tras].map((x) => (x == null ? '?' : x)).join('-');
  // Canales según la etiqueta de la placa («P0 CHANNEL A»); sin etiqueta no se adivina
  function hwChannels(mods) {
    const ch = mods.map((m) => /CHANNEL\s*([A-H])\b|Channel([A-H])-/i.exec(m.bank || m.slot || ''));
    if (!ch.length || ch.some((x) => !x)) return null;
    return new Set(ch.map((x) => (x[1] || x[2]).toUpperCase())).size;
  }
  // Perfil que encaja con la velocidad a la que va la RAM ahora (si hay más de uno con timings distintos, ninguno)
  function hwActive(h) {
    const now = h.modules.find((m) => m.configuredMts)?.configuredMts;
    if (!now) return { now: null, prof: null };
    const near = (p) => Math.abs(p.mts - now) <= 150;
    const ps = h.profiles.filter(near);
    const keys = new Set(ps.map(hwTimings));
    if (ps.length && keys.size === 1) return { now, prof: ps[0] };
    if (!ps.length && h.jedec.some(near)) return { now, jedec: h.jedec.find(near) };
    return { now, prof: null };
  }
  function renderHw() {
    const body = $('hw-body');
    document.querySelectorAll('#hw-tabs button').forEach((b) => { const on = b.dataset.tab === hwTab; b.setAttribute('aria-selected', on); b.setAttribute('aria-checked', on); });
    if (!hw) { body.replaceChildren(el('p', 'empty', 'Leyendo el equipo…')); return; }
    const wrap = el('div', 'gm-tbls');
    if (hwTab === 'cpu') {
      const c = hw.cpu;
      wrap.append(hwCard('Procesador', [['Nombre', c.name.trim()], ['Fabricante', c.vendor], ['Zócalo', c.socket],
        ['Núcleos', c.cores], ['Hilos', c.threads], ['Velocidad base', c.baseMhz ? `${(c.baseMhz / 1000).toFixed(2)} GHz` : null],
        ['Familia · modelo · revisión', c.family != null ? `${c.family} · ${c.model} · ${c.stepping}` : null]]));
      wrap.append(hwCard('Caché', c.caches.length ? c.caches.map((k) => [`L${k.level} ${window.vigiaI18n.t(CACHE_KIND[k.kind] || k.kind)}`,
        `${k.count > 1 ? `${k.count} × ` : ''}${hwKb(k.kb)}${k.ways ? ` · ${window.vigiaI18n.t('{0} vías').replace('{0}', k.ways)}` : ''}`]) : [['Caché', null]]));
      const isa = el('div', 'gm-tbl hw-wide'); isa.append(el('h3', null, 'Instrucciones'));
      const ul = el('ul', 'hw-isa'); ul.append(...c.isa.map((i) => el('li', null, i))); isa.append(c.isa.length ? ul : el('p', 'src', ND));
      wrap.append(isa);
    } else if (hwTab === 'board') {
      const b = hw.board;
      wrap.append(hwCard('Placa base', [['Fabricante', b.maker], ['Modelo', b.model], ['Revisión', b.version]]));
      wrap.append(hwCard('BIOS', [['Fabricante', b.biosVendor], ['Versión', b.biosVersion], ['Fecha', b.biosDate ? new Date(`${b.biosDate}T12:00:00`).toLocaleDateString(window.vigiaI18n.locale(), { year: 'numeric', month: 'short', day: 'numeric' }) : null]]));
      if (b.systemMaker || b.systemModel) wrap.append(hwCard('Equipo', [['Fabricante', b.systemMaker], ['Modelo', b.systemModel]]));
    } else if (hwTab === 'mem') {
      const m = hw.modules, gb = m.reduce((a, x) => a + (x.gb || 0), 0), act = hwActive(hw), chs = hwChannels(m);
      wrap.append(hwCard('Memoria', [['Total', gb ? `${+gb.toFixed(1)} GB` : null], ['Tipo', m.find((x) => x.type)?.type],
        ['Módulos', m.length || null], ['Canales', chs ? (chs === 1 ? 'Uno (single)' : chs === 2 ? 'Dos (dual)' : String(chs)) : null],
        ['Velocidad ahora', act.now ? `${act.now} MT/s` : null],
        ['Timings', act.prof ? `${hwTimings(act.prof)} (${act.prof.name})` : act.jedec ? `CL${act.jedec.cl} (${window.vigiaI18n.t('de fábrica')})` : null]]));
      if (!act.prof) wrap.append(el('p', 'src hw-wide', hw.spdWhy ? hw.spdWhy : 'Ningún perfil de la RAM coincide con la velocidad de ahora: los timings los fijó la BIOS y Windows no los deja leer.'));
      for (const x of m) wrap.append(hwCard(x.slot || 'Módulo', [['Tamaño', x.gb ? `${x.gb} GB` : null], ['Canal', x.bank], ['Fabricante', x.maker], ...(x.chips ? [['Chips', x.chips]] : []), ['Modelo', x.part],
        ['Velocidad', x.configuredMts ? `${x.configuredMts} MT/s` : null]]));
    } else if (hwTab === 'spd') {
      const dimms = [...new Set([...hw.profiles.map((p) => p.dimm), ...hw.jedec.map((j) => j.dimm)])];
      if (!dimms.length) { wrap.append(el('p', 'src hw-wide', hw.spdWhy || 'El servicio no publicó el SPD de los módulos.')); }
      const act = hwActive(hw);
      for (const d of dimms) {
        const card = el('div', 'gm-tbl hw-wide'); card.append(el('h3', null, d));
        const t = el('table', 'hw-spd'), hr = el('tr');
        for (const h of ['Perfil', 'Velocidad', 'CL-tRCD-tRP-tRAS']) hr.append(el('th', null, h));
        t.append(hr);
        for (const p of hw.profiles.filter((x) => x.dimm === d)) {
          const r = el('tr', act.prof && act.prof.name === p.name ? 'on' : null);
          r.append(el('td', null, p.name), el('td', null, `${p.mts} MT/s`), el('td', null, hwTimings(p))); t.append(r);
        }
        for (const j of hw.jedec.filter((x) => x.dimm === d)) {
          const r = el('tr'); r.append(el('td', null, 'De fábrica (JEDEC)'), el('td', null, `${j.mts} MT/s`), el('td', null, j.cl ? `CL${j.cl}` : ND)); t.append(r);
        }
        card.append(t); wrap.append(card);
      }
    } else if (hwTab === 'gpu') {
      if (!hw.gpus.length) wrap.append(el('p', 'src', 'Windows no informó ninguna gráfica.'));
      for (const g of hw.gpus) wrap.append(hwCard(g.name, [['Memoria de vídeo', g.vramGb ? `${g.vramGb} GB` : null], ['Driver', g.driver],
        ['Fecha del driver', g.driverDate], ['Pantalla en esta salida', g.width ? `${g.width} × ${g.height}${g.hz ? ` · ${g.hz} Hz` : ''}` : null]]));
    } else if (hwTab === 'bench') {
      // Velocidad: el último resultado en grande y, si hay uno anterior, si subió o bajó. Lo demás, plegado.
      const card = el('div', 'gm-tbl hw-wide hb');
      const runs = (hw.bench || []).slice().reverse();   // la más nueva primero
      const when = (at) => { const d = new Date(at); return `${d.toLocaleDateString(window.vigiaI18n.locale(), { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(window.vigiaI18n.locale(), { hour: '2-digit', minute: '2-digit' })}`; };
      const pts = (v) => num(Math.round(v));
      const head = el('div', 'hb-head'), ht = el('div');
      ht.append(el('h3', null, 'Velocidad del procesador'), el('p', 'src', 'Mide cuánto trabaja tu procesador. Mídelo antes y después de cambiar algo para ver si ganaste o perdiste.'));
      const go = el('button', 'btn', hwBench.running ? 'Midiendo… (6 s)' : runs.length ? 'Medir otra vez' : 'Medir ahora');
      go.disabled = hwBench.running; go.classList.toggle('busy', hwBench.running);
      go.addEventListener('click', () => { hwBench = { running: true, error: null }; renderHw(); send({ cmd: 'hwBench' }); });
      head.append(ht, go); card.append(head);
      if (hwBench.error) card.append(el('p', 'hb-err', hwBench.error));
      if (!runs.length) card.append(el('p', 'hb-empty', 'Todavía no has medido. Cierra los juegos antes: con uno abierto no se mide.'));
      else {
        const [now] = runs;
        // Si se aplicó el Modo simple, se compara con la última medición de antes; si no, con la anterior.
        const sAt = hw.simpleAt ? new Date(hw.simpleAt) : null;
        const before = sAt && runs.find((r) => new Date(r.at) < sAt);
        const vsSimple = !!(before && new Date(now.at) > sAt);
        const prev = vsSimple ? before : runs[1];
        const diff = (a, b) => (b ? (a - b) / b * 100 : null);
        const stat = (label, sub, v, before) => {
          const s = el('div', 'hb-stat');
          const big = el('strong'); big.append(pts(v), el('small', null, ' puntos'));
          s.append(el('span', 'hb-k', label), big, el('span', 'hb-sub', sub));
          const d = diff(v, before);
          if (d != null) {
            const small = Math.abs(d) < 5;   // umbral elegido, no medido: menos que esto no se vende como cambio
            const c = el('span', `hb-delta ${small ? 'same' : d > 0 ? 'up' : 'down'}`,
              small ? (vsSimple ? 'Igual que antes del Modo simple (menos de un 5 % de diferencia)' : 'Igual que la vez anterior (menos de un 5 % de diferencia)')
                : vsSimple ? (d > 0 ? `${num(Math.round(d))} % más que antes del Modo simple` : `${num(Math.round(-d))} % menos que antes del Modo simple`)
                : (d > 0 ? `${num(Math.round(d))} % más que la vez anterior` : `${num(Math.round(-d))} % menos que la vez anterior`));
            s.append(c);
          }
          return s;
        };
        const g = el('div', 'hb-stats');
        g.append(stat('Un hilo', 'una sola tarea a la vez', now.single, prev && prev.single),
          stat('Todo el procesador', `los ${now.threads} hilos a la vez`, now.multi, prev && prev.multi));
        card.append(g, el('p', 'src hb-foot', `Medido el ${when(now.at)}. Más puntos es mejor. Sirven para comparar este PC consigo mismo, no con otros programas.`));
        // Modo simple: con qué se compara, dicho claro. Esta prueba mide el procesador: casi ningún ajuste la cambia; sirve para ver que nada empeoró.
        if (vsSimple) card.append(el('p', 'src hb-simple', `Comparado con tu medición del ${when(before.at)}, antes del Modo simple (${when(sAt)}). Esta prueba mide el procesador: la mayoría de ajustes no la cambian; sirve para ver que nada empeoró.`));
        else if (sAt && before) card.append(el('p', 'src hb-simple', `Aplicaste el Modo simple el ${when(sAt)}. Mide otra vez (mejor después de reiniciar) para compararlo con antes.`));
        else if (sAt && new Date(now.at) > sAt) card.append(el('p', 'src hb-simple', 'No mediste antes del Modo simple, así que no hay con qué compararlo.'));
        if (runs.length > 1) {
          const det = el('details', 'hb-hist'), sum = el('summary', null, `Mediciones anteriores (${runs.length - 1})`);
          const t = el('table', 'hw-spd'), hr = el('tr');
          for (const h of ['Cuándo', 'Un hilo', 'Todo el procesador']) hr.append(el('th', null, h));
          t.append(hr);
          for (const r of runs.slice(1)) { const tr = el('tr'); tr.append(el('td', null, when(r.at)), el('td', null, pts(r.single)), el('td', null, pts(r.multi))); t.append(tr); }
          det.append(sum, t); card.append(det);
        }
      }
      wrap.append(card);
    }
    body.replaceChildren(wrap);
  }
  document.querySelectorAll('#hw-tabs button').forEach((b) => b.addEventListener('click', () => { hwTab = b.dataset.tab; renderHw(); }));
  $('hw-reload').addEventListener('click', () => { busyBtn($('hw-reload'), true, 'Leyendo…'); send({ cmd: 'hwGet' }); });

  // ---------- ISO de Windows ----------
  let isoSrc = null, isoOut = null, isoBusy = false, isoVer = '11', isoWantLite = false, isoDlOn = false;
  // Windows 11 o 10: solo cambia qué baja de Microsoft y qué opciones tienen sentido
  function isoSetVer(v) {
    isoVer = v === '10' ? '10' : '11';
    document.querySelectorAll('#iso-ver button').forEach((b) => b.setAttribute('aria-checked', b.dataset.ver === isoVer));
    $('iso-h-get').textContent = `Windows ${isoVer} oficial`; $('iso-h-lite').textContent = `Windows ${isoVer} sin relleno`;
    document.querySelectorAll('#view-iso img.iso-logo').forEach((i) => { i.src = `marcas/windows-${isoVer}.svg`; });
    $('iso-tag-req').textContent = isoVer === '10' ? 'Sin soporte de Microsoft' : 'Pide TPM 2.0';
    $('iso-tag-req').classList.toggle('warn', isoVer === '10');
    $('iso-skip-row').hidden = isoVer === '10'; $('usb-skip-row').hidden = isoVer === '10';
    if (isoVer === '10') { $('iso-skip').checked = false; $('usb-skip').checked = false; }
  }
  document.querySelectorAll('#iso-ver button').forEach((b) => b.addEventListener('click', () => { if (!isoBusy) isoSetVer(b.dataset.ver); }));
  // mismo criterio que IsoBuild.UserError (lo vuelve a mirar al crear la ISO)
  const isoReserved = ['administrator', 'administrador', 'administrateur', 'guest', 'invitado', 'invité', 'convidado', 'gast', 'defaultaccount', 'wdagutilityaccount', 'system', 'everyone', 'users', 'usuarios', 'administrators', 'administradores'];
  function isoUserError(u) {
    u = u.trim();
    if (!u) return null;
    if (u.length > 20) return 'Hasta 20 letras.';
    if (/[\u0022/\\[\]:;|=,+*?<>@%]/.test(u)) return 'Sin comillas ni / \\ [ ] : ; | = , + * ? < > @ %.';
    if (/^[. ]*$/.test(u) || u.endsWith('.')) return 'No puede ser solo puntos ni terminar en punto.';
    if (isoReserved.includes(u.toLowerCase())) return `«${u}» lo usa Windows; elige otro.`;
    return null;
  }
  // nombre de la cuenta local (ISO a medida y USB): viene vacío (Windows lo pide al instalar) y se puede escribir uno
  function accUser(p) {
    const on = $(`${p}-local`).checked, v = $(`${p}-user`).value, err = on ? isoUserError(v) : null, h = $(`${p}-user-hint`);
    $(`${p}-user-row`).hidden = !on;
    $(`${p}-user`).classList.toggle('bad', !!err); $(`${p}-user`).setAttribute('aria-invalid', !!err);
    h.classList.toggle('bad', !!err);
    h.textContent = err || (v.trim() ? 'Se crea sin contraseña; pónsela luego en Configuración › Cuentas.' : 'Si lo dejas vacío, Windows te lo pide al instalar.');
    return !err;
  }
  const isoUser = () => accUser('iso'), usbUser = () => accUser('usb');
  $('iso-local').addEventListener('change', () => { isoUser(); isoReady(); });
  $('iso-user').addEventListener('input', () => { isoUser(); isoReady(); });
  function isoApps() {
    const list = bloat.length ? bloat : [];
    const box = $('iso-apps');
    if (box.childElementCount || !list.length) return;
    box.replaceChildren(...list.map((a) => {
      const l = el('label', 'chk'); const c = el('input'); c.type = 'checkbox'; c.dataset.id = a.id; c.checked = a.risk === 'bajo' && !a.useful;
      c.addEventListener('change', isoSum);
      const t = el('span'); t.append(el('b', null, a.name), el('span', null, a.detail)); l.append(c, t); return l;
    }));
    isoSum();
  }
  function isoSum() { const n = document.querySelectorAll('#iso-apps input:checked').length; $('iso-apps-sum').textContent = `Apps que se quitan (${n})`; }
  function isoReady() {
    $('iso-build').disabled = isoBusy || !isoSrc || !isoOut || !isoUser();
    // sin ISO el botón no se apaga: baja la oficial y, al tenerla, lleva solo a «qué cambia»
    $('iso-lite-go').disabled = isoDlOn; $('iso-lite-hint').hidden = !!isoSrc;
  }
  $('iso-pick').addEventListener('click', () => send({ cmd: 'isoPick' }));
  // las tarjetas de arriba llevan a su parte de la página
  const isoJump = (id) => $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  $('iso-lite-go').addEventListener('click', () => {
    if (isoSrc) { isoJump('iso-opts'); return; }
    isoWantLite = true; send({ cmd: 'isoGetWindows', ver: isoVer });
  });
  $('iso-usb-go').addEventListener('click', () => isoJump('iso-usb'));
  $('iso-ms').addEventListener('click', () => send({ cmd: 'isoGetWindows', ver: isoVer }));
  $('iso-dl-cancel').addEventListener('click', () => { busyBtn($('iso-dl-cancel'), true, 'Cancelando…'); send({ cmd: 'isoDlCancel' }); });
  let isoDlVer = '11';
  function isoDl(d) {
    const box = $('iso-dl'), src = $('iso-src');
    if (d.state === 'busy') return;
    if (d.state === 'start') {
      box.hidden = false; $('iso-pick').disabled = $('iso-ms').disabled = true; busyBtn($('iso-dl-cancel'), false, 'Cancelar');
      isoDlOn = true; isoReady();
      isoDlVer = d.ver === '10' ? '10' : '11'; $('iso-dl-step').textContent = `Bajando Windows ${isoDlVer} de Microsoft`; $('iso-dl-bar').style.width = '0'; $('iso-dl-line').textContent = d.path;
      return;
    }
    if (d.state === 'progress') {
      $('iso-dl-bar').style.width = d.pct >= 0 ? `${d.pct}%` : '0';
      $('iso-dl-step').textContent = d.pct >= 0 ? `Bajando Windows ${isoDlVer} de Microsoft · ${d.pct} %` : `Bajando Windows ${isoDlVer} de Microsoft`;
      if (d.total > 0) $('iso-dl-line').textContent = `${gb(d.received)} de ${gb(d.total)}`;
      return;
    }
    box.hidden = true; $('iso-pick').disabled = $('iso-ms').disabled = false; isoDlOn = false; isoReady();
    if (d.state === 'error') isoWantLite = false;
    if (d.state === 'error') { src.textContent = d.message; src.classList.add('bad'); if (!usbIso) $('usb-iso').textContent = d.message; }
  }
  $('iso-saveas').addEventListener('click', () => isoSrc && send({ cmd: 'isoSaveAs', source: isoSrc.path }));
  $('iso-cancel').addEventListener('click', () => { busyBtn($('iso-cancel'), true, 'Cancelando…'); send({ cmd: 'isoCancel' }); });
  function renderIsoSource(s) {
    if (s.busy) { $('iso-src').textContent = `Leyendo ${s.path}…`; $('iso-src').classList.remove('bad'); return; }
    if (s.error) { $('iso-src').textContent = `${s.path}: ${s.error}`; $('iso-src').classList.add('bad'); isoSrc = null; $('iso-opts').hidden = $('iso-go').hidden = true; isoReady(); return; }
    $('iso-src').classList.remove('bad');
    isoSrc = s; $('iso-src').textContent = `${s.path} · ${gb(s.bytes)}`;
    if (!usbIso) usbSetIso(s.path, s.bytes);
    const sel = $('iso-ed');
    sel.replaceChildren(...s.editions.map((e) => { const o = el('option', null, e.name); o.value = e.index; return o; }));
    const pro = s.editions.find((e) => /\bPro\b/i.test(e.name) && !/Education|Workstation|N\b/i.test(e.name)); if (pro) sel.value = pro.index;
    sel.disabled = s.editions.length < 2;
    isoOut = s.path.replace(/\.iso$/i, '') + '-vigia.iso';
    $('iso-out').textContent = `Se guarda como ${isoOut}`;
    $('iso-opts').hidden = $('iso-go').hidden = false;
    if (!bloat.length) send({ cmd: 'bloatList' }); else isoApps();
    isoReady();
    if (isoWantLite) { isoWantLite = false; isoJump('iso-opts'); }   // venía de «Elegir qué cambia» sin ISO
  }
  $('iso-build').addEventListener('click', () => {
    isoBusy = true; isoReady();
    $('iso-result').textContent = ''; $('iso-result').classList.remove('bad');
    $('iso-run').hidden = false; $('iso-step').textContent = 'Empezando…'; $('iso-line').textContent = ''; $('iso-bar').style.width = '0';
    busyBtn($('iso-cancel'), false, 'Cancelar');
    send({ cmd: 'isoBuild', options: {
      source: isoSrc.path, output: isoOut, index: +$('iso-ed').value,
      apps: [...document.querySelectorAll('#iso-apps input:checked')].map((c) => c.dataset.id),
      noAds: $('iso-ads').checked, localAccount: $('iso-local').checked, user: $('iso-local').checked ? ($('iso-user').value.trim() || null) : null, skipChecks: isoVer !== '10' && $('iso-skip').checked,
      noTelemetry: $('iso-tele').checked, noBitLocker: $('iso-bitlocker').checked,
    } });
  });
  function isoProgress(p) {
    $('iso-step').textContent = `Paso ${p.num} de ${p.of}: ${p.step}`;
    const bar = $('iso-bar').parentElement;
    if (p.pct == null) { bar.classList.add('indet'); $('iso-line').textContent = ''; }
    else { bar.classList.remove('indet'); $('iso-bar').style.width = `${p.pct}%`; $('iso-line').textContent = `${Math.floor(p.pct)} %`; }
  }
  function isoDone(d) {
    isoBusy = false; $('iso-run').hidden = true; isoReady();
    const r = $('iso-result'); r.classList.toggle('bad', !d.ok);
    if (!d.ok) { r.textContent = d.message; return; }
    r.replaceChildren(`${d.message} ${gb(d.bytes)} en ${Math.max(1, Math.round(d.minutes))} min. `);
    const b = el('button', 'btn sp-inline', 'Mostrar en la carpeta'); b.addEventListener('click', () => send({ cmd: 'isoShow', path: d.output })); r.append(b);
    usbSetIso(d.output, d.bytes);
  }

  // ---------- pasar a un USB ----------
  let usbIso = null, usbDrives = [], usbBusy = false;
  function usbSetIso(path, bytes) { usbIso = path; $('usb-iso').textContent = `${path}${bytes ? ` · ${gb(bytes)}` : ''}`; usbReady(); }
  function usbSel() { return usbDrives.find((d) => String(d.number) === $('usb-drive').value) || null; }
  function usbReady() {
    $('usb-go').disabled = usbBusy || !usbIso || !usbSel() || !usbUser();
    for (const id of ['usb-legacy', 'usb-skip', 'usb-local', 'usb-user']) $(id).disabled = usbBusy;
  }
  // pregunta antes de algo que no tiene vuelta atrás; resuelve true solo si se pulsa el botón rojo
  function ask(title, text, yes) {
    const d = $('ask'); $('ask-t').textContent = title; $('ask-p').textContent = text; $('ask-yes').textContent = yes;
    return new Promise((res) => {
      const done = (v) => { d.removeEventListener('close', onClose); if (d.open) d.close(); res(v); };
      const onClose = () => done(false);
      $('ask-yes').onclick = () => done(true); $('ask-no').onclick = () => done(false);
      d.addEventListener('close', onClose); d.showModal(); $('ask-no').focus();
    });
  }
  let usbDenied = false;
  function usbList(list) {
    busyBtn($('usb-refresh'), false, 'Analizar');
    const r = $('usb-result');
    if (list && !Array.isArray(list)) { usbDenied = true; r.textContent = list.error || ''; r.classList.add('bad'); list = []; }
    else if (usbDenied) { usbDenied = false; r.textContent = ''; r.classList.remove('bad'); }
    usbDrives = list || [];
    const sel = $('usb-drive'), keep = sel.value;
    sel.replaceChildren(...usbDrives.map((d) => { const o = el('option', '', `${d.name} · ${gb(d.bytes)}${d.letters?.length ? ` · ${d.letters.map((l) => l + ':').join(' ')}` : ''}`); o.value = String(d.number); return o; }));
    if (usbDrives.some((d) => String(d.number) === keep)) sel.value = keep;
    $('usb-none').hidden = usbDrives.length > 0; sel.hidden = !usbDrives.length;
    usbReady();
  }
  $('usb-pick').addEventListener('click', () => send({ cmd: 'usbPickIso' }));
  // la misma descarga oficial de la tarjeta de arriba; al terminar, la ISO queda puesta aquí sola
  $('usb-ms').addEventListener('click', () => { if (!usbIso) $('usb-iso').textContent = `Bajando Windows ${isoVer} de Microsoft… Cuando termine se pone aquí sola.`; send({ cmd: 'isoGetWindows', ver: isoVer }); });
  // se puso o se quitó una memoria: se vuelve a mirar sin pulsar nada (solo en esta pantalla y sin grabar)
  let usbRescan = 0;
  function usbChanged() {
    if (usbBusy || $('view-iso').hidden) return;
    clearTimeout(usbRescan); usbRescan = setTimeout(() => { if (!usbBusy) send({ cmd: 'usbList' }); }, 300);
  }
  $('usb-refresh').addEventListener('click', () => { busyBtn($('usb-refresh'), true, 'Buscando…'); send({ cmd: 'usbList' }); });
  $('usb-drive').addEventListener('change', usbReady);
  $('usb-local').addEventListener('change', usbReady);
  $('usb-user').addEventListener('input', usbReady);
  $('usb-go').addEventListener('click', async () => {
    const d = usbSel(); if (!d || !usbIso) return;
    if (!await ask('¿Seguro?', `Se va a borrar todo lo que tiene ${d.name} (${gb(d.bytes)}). No se puede recuperar.`, 'Borrar y pasar')) return;
    usbBusy = true; usbReady();
    $('usb-result').textContent = ''; $('usb-result').classList.remove('bad');
    $('usb-run').hidden = false; $('usb-step').textContent = 'Empezando…'; $('usb-line').textContent = ''; $('usb-bar').style.width = '0';
    busyBtn($('usb-cancel'), false, 'Cancelar');
    send({ cmd: 'usbWrite', iso: usbIso, number: d.number, serial: d.serial, legacy: $('usb-legacy').checked,
      skipChecks: isoVer !== '10' && $('usb-skip').checked, localAccount: $('usb-local').checked,
      user: $('usb-local').checked ? ($('usb-user').value.trim() || null) : null });
  });
  $('usb-cancel').addEventListener('click', () => { busyBtn($('usb-cancel'), true, 'Cancelando…'); send({ cmd: 'usbCancel' }); });
  function usbProgress(p) {
    $('usb-step').textContent = `Paso ${p.num} de ${p.of}: ${p.step}`;
    const bar = $('usb-bar').parentElement;
    if (p.pct == null) { bar.classList.add('indet'); $('usb-line').textContent = ''; }
    else { bar.classList.remove('indet'); $('usb-bar').style.width = `${p.pct}%`; $('usb-line').textContent = `${Math.floor(p.pct)} %`; }
  }
  function usbDone(d) {
    usbBusy = false; $('usb-run').hidden = true;
    const r = $('usb-result'); r.classList.toggle('bad', !d.ok);
    r.textContent = d.ok ? `${d.message} Tardó ${Math.max(1, Math.round(d.minutes))} min.` : d.message;
    send({ cmd: 'usbList' });
  }

  // ---------- herramientas ----------
  // Logo de cada herramienta: el icono del archivo que ya está en el equipo (lo extrae Vigia, t.icon) o, si no hay
  // archivo, un glifo propio de trazo simple que toma el color del texto. viewBox 24×24.
  const toolGlyphs = {
    window: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9h18M6 6.8h.01M8.5 6.8h.01"/>',
    sliders: '<path d="M4 7h8M16 7h4M4 12h3M11 12h9M4 17h10M18 17h2"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="17" r="2"/>',
    wrench: '<path d="M14.5 4.2a4.5 4.5 0 0 0-4.6 6.2L4.3 16a1.9 1.9 0 0 0 2.7 2.7l5.6-5.6a4.5 4.5 0 0 0 6.2-4.6l-2.6 2.6-2.6-.7-.7-2.6z"/>',
    terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7 10l3 2.5L7 15M12.5 15H17"/>',
    restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9M12 8.5V12l2.5 1.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
    gpu: '<rect x="2.5" y="6.5" width="19" height="10.5" rx="1.5"/><circle cx="9" cy="11.75" r="2.75"/><path d="M15 10h3.5M15 13.5h3.5M5 17v2.5M9 17v2.5"/>',
    fan: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.3"/><path d="M12 10.7c-.4-2.6.6-4.6 3-5M13.1 12.7c2.5.9 3.7 2.8 3 5.1M10.9 12.6c-2 1.7-4.3 1.8-5.9.2"/>',
    power: '<path d="M12 3.5V11"/><path d="M7.2 6.6a7 7 0 1 0 9.6 0"/>',
  };
  const toolGroupGlyph = { 'Windows': 'window', 'Configuración rápida': 'sliders', 'Reparar Windows': 'wrench', 'Información': 'info',
    'GPU': 'gpu', 'Ventiladores': 'fan', 'Inicio de Windows': 'power' };
  function toolLogo(t) {
    if (t.icon) {
      const img = el('img', 'tool-logo');
      img.src = t.icon; img.alt = ''; img.width = 32; img.height = 32; img.draggable = false;
      img.setAttribute('aria-hidden', 'true');
      img.addEventListener('error', () => img.replaceWith(toolGlyph(t)), { once: true });
      return img;
    }
    return toolGlyph(t);
  }
  // programa no instalado: no hay archivo del que sacar su logo y Vigia no descarga nada; va un monograma neutro
  function toolMono(name) {
    const w = name.split(/[\s\-]+/).filter(Boolean);
    return (w.length > 1 ? w[0][0] + w[1][0] : name.slice(0, 2)).toUpperCase();
  }
  // programas del catálogo sin instalar: su logo va dentro de Vigia (marcas/apps/<id>.png, 64×64); si falta, el monograma
  const toolBrand = new Set(['cpuz', 'gpuz', 'hwinfo', 'procexp', 'afterburner', 'ddu', 'inspector', 'autoruns']);
  function toolGlyph(t) {
    if (t.kind === 'app' && !t.found && toolBrand.has(t.id)) {
      const img = el('img', 'tool-logo tool-brand');
      img.src = `marcas/apps/${t.id}.png`; img.alt = ''; img.width = 32; img.height = 32; img.draggable = false;
      img.setAttribute('aria-hidden', 'true');
      img.addEventListener('error', () => img.replaceWith(toolGlyph({ ...t, id: '' })), { once: true });
      return img;
    }
    if (t.kind === 'app' && !t.found) { const m = el('span', 'tool-logo tool-mono', toolMono(t.name)); m.setAttribute('aria-hidden', 'true'); return m; }
    const key = t.kind === 'cmd' ? 'terminal' : t.kind === 'action' ? 'restore' : toolGroupGlyph[t.group] || 'window';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'tool-logo tool-glyph');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.innerHTML = toolGlyphs[key];
    return svg;
  }
  function renderTools(p) {
    const apps = p.items.filter((t) => t.kind === 'app');
    const have = apps.filter((t) => t.found).length;
    $('tl-sub').textContent = `${p.items.length - apps.length} herramientas de Windows y ${apps.length} programas conocidos (${have} instalados). Vigia solo los abre.`;
    const groups = [...new Set(p.items.map((t) => t.group))];
    $('tl-groups').replaceChildren(...groups.map((g) => {
      const sec = el('section', 'tw-group'); sec.append(el('h2', null, g));
      const grid = el('div', 'tools');
      p.items.filter((t) => t.group === g).forEach((t) => {
        const card = el('div', 'tool');
        const install = t.kind === 'app' && !t.found;
        const b = el('button', 'btn', install ? 'Instalar' : t.kind === 'cmd' || t.kind === 'action' ? 'Ejecutar' : 'Abrir');
        b.dataset.tool = t.id;
        b.addEventListener('click', async () => {
          // reparaciones, programas de otros e instalaciones: primero se explica y se pregunta
          if (install) {
            if (!await ask(`Instalar ${t.name}`, `Editor: ${t.publisher}. Paquete de WinGet: ${t.winget}. Web oficial: ${t.url}. Se abre una ventana con la instalación desde el repositorio oficial de WinGet; si el instalador necesita permisos, Windows te lo pregunta.${t.warning ? ` ${t.warning}` : ''}`, 'Instalar')) return;
          } else if (t.confirm) {
            if (!await ask(t.name, `${t.detail}${t.warning ? ` ${t.warning}` : ''}`, t.kind === 'app' ? 'Abrir' : 'Ejecutar')) return;
          }
          if (t.id === 'restorepoint') busyBtn(b, true, 'Creando…');
          send({ cmd: install ? 'toolInstall' : 'toolOpen', id: t.id });
        });
        const info = el('p', null, t.detail);
        const head = el('div', 'tool-head');
        head.append(toolLogo(t), el('strong', null, t.name));
        card.append(head, b, info);
        if (t.kind === 'app') card.append(el('p', 'note', `${t.publisher} · ${install ? 'No instalado' : 'Instalado'}`));
        else if (t.warning) card.append(el('p', 'note', t.warning));
        grid.append(card);
      });
      sec.append(grid);
      return sec;
    }));
  }

  // ---------- inicio de Windows ----------
  const suOrder = ['Programas', 'Tareas programadas', 'Servicios'];
  let suList = [];
  const suNote = {
    'Programas': 'Apagarlos es lo mismo que en el Administrador de tareas.',
    'Tareas programadas': 'Tareas que se lanzan al encender o al iniciar sesión. Se deshabilitan, no se borran.',
    'Servicios': 'Servicios de otros programas. Apagar = pasan a manual: arrancan cuando el programa los pida.',
  };
  function renderStartup(list) {
    busyBtn($('su-reload'), false, 'Analizar');
    suList = list;
    const on = list.filter((s) => s.enabled).length;
    $('su-sub').textContent = `${plural(list.length, 'cosa arranca', 'cosas arrancan')} con Windows; ${on} ${on === 1 ? 'encendida' : 'encendidas'}.`;
    suPaint();
  }
  // filtro por nombre: también busca en el editor y en el comando, sin tildes ni mayúsculas
  const suPlain = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function suMatch(s, q) {
    if (!q) return true;
    return [s.name, s.publisher, s.command, s.where].some((t) => suPlain(t).includes(q));
  }
  function suPaint() {
    const q = suPlain($('su-find') ? $('su-find').value.trim() : '');
    const list = suList.filter((s) => suMatch(s, q));
    if (!list.length) {
      $('su-groups').replaceChildren(el('p', 'empty', q ? 'Nada coincide con lo que buscas.' : 'Nada arranca con Windows.'));
      return;
    }
    $('su-groups').replaceChildren(...suOrder.filter((g) => list.some((s) => s.group === g)).map((g) => {
      const sec = el('section', 'tw-group');
      sec.append(el('h2', null, g), el('p', 'sub su-note', suNote[g]));
      const ul = el('ul', 'rows');
      list.filter((s) => s.group === g).forEach((s) => {
        const li = el('li', `row su${s.enabled ? '' : ' is-off'}`);
        const body = el('div');
        const title = el('strong', null, s.name);
        body.append(title, el('p', null, [s.publisher, s.where].filter(Boolean).join(' · ')), Object.assign(el('p', 'src cmd', s.command), { title: s.command }));
        const gone = s.missing;                        // el programa ya no está en el disco
        // las apps de la Store las limpia Windows al desinstalarlas: ahí no se ofrece quitar
        const esStore = String(s.id || '').startsWith('store:');
        const esTarea = String(s.id || '').startsWith('task:');
        const quitable = gone && !esStore && (g === 'Programas' || esTarea);
        if (gone) body.append(el('p', 'note', esStore
          ? 'Esa app ya no está en el PC. Windows limpia esto solo cuando la desinstalas.'
          : esTarea
            ? 'El programa ya no está en el PC: esta tarea no arranca nada. Quitarla no borra nada tuyo.'
            : 'El programa ya no está en el PC: solo queda esta entrada. Quitarla no borra nada tuyo.'));
        const b = quitable ? el('button', 'btn primary', 'Quitar') : el('button', `btn${s.enabled ? '' : ' primary'}`, s.enabled ? 'Apagar' : 'Encender');
        b.addEventListener('click', () => {
          if (quitable) { busyBtn(b, true, 'Quitando…'); send({ cmd: 'startupRemove', id: s.id }); return; }
          busyBtn(b, true, s.enabled ? 'Apagando…' : 'Encendiendo…'); send({ cmd: 'startupSet', id: s.id, on: !s.enabled });
        });
        li.append(el('span', `state ${s.enabled && !gone ? 'applied' : ''}`, gone ? 'Ya no está' : s.enabled ? 'Arranca' : 'Apagado'), body, b);
        ul.append(li);
      });
      sec.append(ul);
      return sec;
    }));
  }
  $('su-reload').addEventListener('click', () => { busyBtn($('su-reload'), true, 'Analizando…'); send({ cmd: 'startupList' }); });
  $('su-find').addEventListener('input', () => { if (suList.length) suPaint(); });
  // apagar todos los programas de una vez (Vigia y lo crítico se quedan); dos pasos
  let suArmed = 0;
  function suDisarm() { if (suArmed) clearTimeout(suArmed); suArmed = 0; const b = $('su-all'); b.textContent = 'Apagar todos los programas'; b.classList.remove('primary'); }
  function suAllShow(list) {
    const n = list.filter((s) => s.group === 'Programas' && s.enabled && !s.keep && !s.ours).length;
    $('su-all').hidden = $('su-all-note').hidden = n === 0;
    suDisarm();
  }
  $('su-all').addEventListener('click', () => {
    const b = $('su-all');
    if (!suArmed) { suArmed = setTimeout(suDisarm, 6000); b.textContent = '¿Seguro? Apagar todos'; b.classList.add('primary'); return; }
    suDisarm(); busyBtn(b, true, 'Apagando…'); send({ cmd: 'startupOffAll' });
  });
  function suAllDone(r) {
    busyBtn($('su-all'), false, 'Apagar todos los programas');
    const res = $('su-result'); res.classList.toggle('bad', r.failed.length > 0);
    const parts = [`${plural(r.off, 'programa apagado', 'programas apagados')}.`];
    if (r.kept) parts.push(`Se quedan encendidos: Vigia y ${r.keptNames.join(', ')}.`); else parts.push('Vigia sigue encendida.');
    if (r.failed.length) parts.push(`No se pudo con: ${r.failed.join('; ')}.`);
    res.textContent = parts.join(' ');
  }


  // ---------- juegos ----------
  const fpsFmt = (n) => (Math.round(n * 10) / 10).toLocaleString(window.vigiaI18n.locale(), { maximumFractionDigits: n >= 100 ? 0 : 1 });
  const gmBase = (game) => localStorage.getItem('vigia.fpsBase.' + game);
  function gmSetup(s) {
    const out = [];
    if (s.modo) out.push(`modo ${s.modo}`);
    if (s.perfil) out.push(s.perfil === 'sí' ? 'perfil de Vigia' : 'sin perfil de Vigia');
    if (s.ajustes != null) out.push(`${s.ajustes} ajustes de Vigia`);
    if (s.pantalla) out.push(s.pantalla);
    return out.join(' · ');
  }
  function renderFpsState(st) {
    const m = $('gm-measure'), c = $('gm-cancel'), p = $('gm-state');
    if (!m) return;   // la medida de FPS ya no sale en Juegos
    m.hidden = st.active; c.hidden = !st.active; $('gm-dur').disabled = st.active;
    if (st.phase === 'waiting') p.textContent = 'Esperando tu juego. Ábrelo y juega normal; Vigia empieza sola cuando lo tengas delante.';
    else if (st.phase === 'found') p.textContent = `${st.game} detectado. Empiezo a medir en unos segundos, cuando termine de cargar.`;
    else if (st.phase === 'measuring') p.textContent = `Midiendo ${st.game}: ${Math.floor(st.done / 60)}:${String(st.done % 60).padStart(2, '0')} de ${Math.round(st.target / 60)} min. Si sales del juego, se pausa.`;
    else if (st.phase === 'done') p.textContent = `Medición de ${st.game} guardada.`;
    else if (st.phase === 'error') p.textContent = st.error || 'No se pudo medir.';
    else p.textContent = '';
  }
  function renderFps(fps) {
    if (!$('gm-compare')) return;
    renderFpsState(fps.state);
    const hist = [...fps.history].reverse();
    // comparación por juego: la medición marcada como «antes» (o la primera) contra la última
    const games = [...new Set(hist.map((r) => r.game))];
    $('gm-compare').replaceChildren(...games.map((g) => {
      const runs = fps.history.filter((r) => r.game === g);
      const last = runs[runs.length - 1];
      const base = runs.find((r) => r.id === gmBase(g)) || runs[0];
      const box = el('div', 'gm-cmp');
      box.append(el('strong', null, g));
      if (base === last) {
        box.append(el('p', null, `${fpsFmt(last.avg)} FPS de media, ${fpsFmt(last.low1)} en el 1 % más lento y ${fpsFmt(last.max)} de máximo.`),
          el('p', 'src', 'Optimiza y mide otra partida igual para ver la diferencia.'));
        return box;
      }
      // la diferencia sale de los números que se ven, para que la resta cuadre a ojo
      const shown = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
      const d = shown(last.avg) - shown(base.avg), pct = base.avg ? (d / shown(base.avg)) * 100 : 0;
      const dl = shown(last.low1) - shown(base.low1);
      const big = el('p', `gm-delta ${d >= 0 ? 'up' : 'down'}`, `${d >= 0 ? '+' : '−'}${fpsFmt(Math.abs(d))} FPS (${d >= 0 ? '+' : '−'}${fpsFmt(Math.abs(pct))} %)`);
      const grid = el('div', 'gm-grid');
      [['', 'Media', '1 % bajos', 'Máximo'], ['Antes', fpsFmt(base.avg), fpsFmt(base.low1), fpsFmt(base.max)], ['Ahora', fpsFmt(last.avg), fpsFmt(last.low1), fpsFmt(last.max)]]
        .forEach((row, i) => row.forEach((c) => grid.append(el('span', i === 0 ? 'gm-h' : null, c))));
      box.append(big, grid);
      box.append(el('p', 'src', `1 % bajos: ${dl >= 0 ? '+' : '−'}${fpsFmt(Math.abs(dl))} FPS. Es lo que notas como tirones; importa tanto como la media.`));
      const bm = base.setup?.modo, lm = last.setup?.modo;
      if (bm && lm && bm !== lm) box.append(el('p', 'src', `Cambió el modo del juego (${bm} → ${lm}): parte de la diferencia viene de ahí, no solo de optimizar Windows.`));
      const br = base.setup?.pantalla, lr = last.setup?.pantalla;
      if (br && lr && br !== lr) box.append(el('p', 'src', `Las dos mediciones no son comparables: cambió la pantalla (${br} → ${lr}).`));
      if (Math.abs(pct) < 3) box.append(el('p', 'src', 'Menos de un 3 % de diferencia entra en lo normal entre una partida y otra: para estar seguro, mide otra vez.'));
      return box;
    }));
    $('gm-hist').replaceChildren(...(hist.length ? hist.map((r) => {
      const li = el('li', 'row gm-run');
      const body = el('div');
      const d = new Date(r.at);
      body.append(el('strong', null, `${r.game} · ${fpsFmt(r.avg)} FPS`),
        el('p', null, `1 % bajos ${fpsFmt(r.low1)} · máximo ${fpsFmt(r.max)} · ${Math.round(r.seconds / 60 * 10) / 10} min medidos`),
        // mediciones nuevas: frametimes y tirones (las viejas no los tienen y no se inventan)
        ...(r.p99Ms != null ? [el('p', 'src', `0,1 % bajos ${r.low01 != null ? fpsFmt(r.low01) : 'sin muestras suficientes'} · frametime medio ${r.avgMs} ms · P95 ${r.p95Ms} ms · P99 ${r.p99Ms} ms · ${plural(r.stutters || 0, 'tirón', 'tirones')}`)] : []),
        ...(r.source === 'd3d9' ? [el('p', 'src', 'Medido en DirectX 9.')] : []),
        el('p', 'src', `${d.toLocaleDateString(window.vigiaI18n.locale(), { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(window.vigiaI18n.locale(), { hour: '2-digit', minute: '2-digit' })} · ${gmSetup(r.setup || {})}`));
      const acts = el('div', 'gm-acts');
      const isBase = (gmBase(r.game) || fps.history.find((x) => x.game === r.game)?.id) === r.id;
      const mark = el('button', 'btn', isBase ? 'Es el «antes»' : 'Usar como «antes»');
      mark.disabled = isBase;
      mark.addEventListener('click', () => { localStorage.setItem('vigia.fpsBase.' + r.game, r.id); renderFps(fps); });
      const del = el('button', 'btn', 'Borrar');
      del.addEventListener('click', () => { del.disabled = true; send({ cmd: 'fpsDelete', id: r.id }); });
      acts.append(mark, del);
      li.append(el('span', `state ${isBase ? '' : 'applied'}`, isBase ? 'Antes' : 'Después'), body, acts);
      return li;
    }) : [el('li', 'empty', 'Todavía no hay mediciones. Mide una partida ahora, antes de optimizar: esa será tu referencia.')]));
  }
  $('gm-reload').addEventListener('click', () => { busyBtn($('gm-reload'), true, 'Recargando…'); send({ cmd: 'gamesGet' }); send({ cmd: 'nvGet' }); });
  $('gl-add').addEventListener('click', () => { $('gl-msg').textContent = ''; send({ cmd: 'gameAdd' }); });

  // ---------- copias de seguridad ----------
  const bkKind = { juegos: 'Juegos', ajustes: 'Ajustes', inicio: 'Inicio de Windows', pantalla: 'Pantalla', apps: 'Apps', fondo: 'Fondo de pantalla', restauracion: 'Restauración' };
  function bkWhen(s) {
    const d = new Date(s);
    return d.toLocaleDateString(window.vigiaI18n.locale(), { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(window.vigiaI18n.locale(), { hour: '2-digit', minute: '2-digit' });
  }
  function bkArm(b, idle, armedText, onGo) {
    let armed = false;
    b.addEventListener('click', () => {
      if (!armed) { armed = true; b.textContent = armedText; b.classList.add('primary'); setTimeout(() => { if (armed) { armed = false; b.textContent = idle; b.classList.remove('primary'); } }, 4000); return; }
      armed = false; onGo();
    });
  }
  // la copia fija de cómo estaba todo antes de Vigia
  function renderOriginal(o) {
    const box = $('bk-original');
    if (!o) { box.replaceChildren(el('p', 'src', 'Guardando cómo está tu PC ahora, antes de cualquier cambio…')); return; }
    const n = o.counts || {};
    const parts = [];
    if (n.tweak) parts.push(plural(n.tweak, 'ajuste de Windows', 'ajustes de Windows'));
    const st = (n.reg || 0) + (n.task || 0);
    if (st) parts.push(plural(st, 'valor de inicio de Windows', 'valores de inicio de Windows'));
    if (n.display) parts.push('la resolución');
    if (n.appx) parts.push(plural(n.appx, 'app instalada', 'apps instaladas'));
    if (n.wallpaper) parts.push('el fondo de pantalla');
    const body = el('div');
    body.append(el('strong', null, 'Cómo estaba tu PC antes de Vigia'),
      el('p', null, `Guardada el ${bkWhen(o.at)}, antes del primer cambio. Esta copia nunca se borra.`),
      el('p', 'src'));
    // cada parte en su nodo: así se traduce sola («35» + «ajustes de Windows»)
    parts.forEach((x, i) => { if (i) body.lastChild.append(' · '); body.lastChild.append(el('span', null, x)); });
    if (o.restorePoint) body.append(el('p', 'src', 'Con punto de restauración de Windows del mismo momento.'));
    if (o.restoredAt) body.append(el('p', 'src', `Usada el ${bkWhen(o.restoredAt)}.`));
    (o.limits || []).forEach((x) => body.append(el('p', 'src', x)));
    const b = el('button', 'btn', 'Volver a como estaba');
    bkArm(b, 'Volver a como estaba', '¿Seguro? Deshace todo lo de Vigia', () => { busyBtn(b, true, 'Restaurando…'); send({ cmd: 'backupRestore', id: o.id }); });
    box.replaceChildren(body, b);
  }
  function renderBackups(all) {
    busyBtn($('bk-reload'), false, 'Analizar');
    renderOriginal(all.find((c) => c.kind === 'original'));
    const list = all.filter((c) => c.kind !== 'original');
    $('bk-sub').textContent = list.length
      ? `${plural(list.length, 'copia guardada', 'copias guardadas')}. Antes de cada cambio, Vigia guarda cómo estaba todo; restaurar también guarda una copia, por si quieres deshacerlo.`
      : 'Todavía no hay copias de cambios. Se crea una antes de cada ajuste, apagado de inicio, cambio de pantalla o app quitada.';
    if (!list.length) { $('bk-list').replaceChildren(el('li', 'empty', 'Aún no has cambiado nada con Vigia.')); return; }
    $('bk-list').replaceChildren(...list.map((c) => {
      const li = el('li', 'row bk');
      const body = el('div');
      const lines = c.lines.slice(0, 4).join(' · ') + (c.lines.length > 4 ? ` y ${c.lines.length - 4} más` : '');
      body.append(el('strong', null, c.title), el('p', null, `${bkKind[c.kind] || c.kind} · ${bkWhen(c.at)}`));
      if (!c.title.endsWith(lines)) body.append(Object.assign(el('p', 'src cmd', lines), { title: c.lines.join('\n') }));
      if (c.restorePoint) body.append(el('p', 'src', 'Con punto de restauración de Windows.'));
      if (c.restoredAt) body.append(el('p', 'src', `Restaurada el ${bkWhen(c.restoredAt)}.`));
      (c.limits || []).forEach((x) => body.append(el('p', 'src', x)));
      const b = el('button', 'btn', 'Restaurar');
      bkArm(b, 'Restaurar', '¿Seguro? Restaurar', () => { busyBtn(b, true, 'Restaurando…'); send({ cmd: 'backupRestore', id: c.id }); });
      li.append(el('span', `state${c.restoredAt ? '' : ' applied'}`, c.restoredAt ? 'Usada' : 'Guardada'), body, b);
      return li;
    }));
  }
  $('bk-reload').addEventListener('click', () => { busyBtn($('bk-reload'), true, 'Leyendo…'); send({ cmd: 'backupsList' }); });

  // ---------- resolución estirada (en Juegos) ----------
  let dsTimer = null, dsNative = null, dsFortnite = false, dsRates = {}, dsCurHz = 0;
  const dsRes = (m) => `${m.width} × ${m.height}`;
  // Los Hz que la pantalla ofrece en esa resolución, de más a menos. Solo se ofrece lo que existe:
  // una frecuencia inventada deja la pantalla en negro.
  function dsFillHz() {
    const sel = $('ds-hz'), v = $('ds-mode').value;
    const key = v === 'custom' ? `${Math.round(+$('ds-w').value)}x${Math.round(+$('ds-h').value)}` : v;
    const list = dsRates[key] || [];
    const antes = +sel.value || dsCurHz;
    sel.replaceChildren(...list.map((hz) => { const o = el('option', null, `${hz} Hz`); o.value = String(hz); return o; }));
    sel.hidden = list.length < 2;   // con una sola frecuencia no hay nada que elegir
    if (list.length) sel.value = String(list.includes(antes) ? antes : list[0]);
  }
  function renderDisplay(d) {
    const n = d.native, c = d.current;
    dsNative = d.saved || n;
    $('ds-restore').hidden = !d.saved;
    if (!n || !c) { $('ds-sub').textContent = 'No pude leer la pantalla principal.'; return; }
    const same = (m) => Math.abs(m.width / m.height - dsNative.width / dsNative.height) < 0.02;
    const changed = d.stretched && d.saved;
    $('ds-sub').textContent = changed
      ? (same(c) ? (c.hz > 1 ? `Ahora: ${dsRes(c)} a ${c.hz} Hz. La normal es ${dsRes(d.saved)}.` : `Ahora: ${dsRes(c)}. La normal es ${dsRes(d.saved)}.`)
        : (c.hz > 1 ? `Ahora: ${dsRes(c)} estirada a ${c.hz} Hz. La normal es ${dsRes(d.saved)}.` : `Ahora: ${dsRes(c)} estirada. La normal es ${dsRes(d.saved)}.`))
      : c.hz > 1 ? `Ahora: ${dsRes(c)} a ${c.hz} Hz.` : `Ahora: ${dsRes(c)}.`;
    // primero las que la tarjeta ya tiene; luego las de la lista de Vigia, que se crean en su panel al aplicarlas
    const extra = d.extra || [];
    const opt = (m) => {
      const o = el('option', null, dsRes(m));   // solo la resolución, sin apodos (HD, Full HD, 2K…)
      o.value = `${m.width}x${m.height}`;
      return o;
    };
    const all = [...d.options, ...extra];
    const group = (label, list) => { const g = el('optgroup'); g.label = label; g.append(...list.map((m) => opt(m))); return g; };
    const normals = all.filter(same), stretched = all.filter((m) => !same(m));
    const other = el('option', null, 'Otra…'); other.value = 'custom';
    $('ds-mode').replaceChildren(...[normals.length && group('Normales', normals), stretched.length && group('Estiradas', stretched)].filter(Boolean), other);
    const cur = `${c.width}x${c.height}`;
    $('ds-mode').value = d.stretched && all.some((m) => `${m.width}x${m.height}` === cur) ? cur
      : all.some((m) => m.width === 1440 && m.height === 1080) ? '1440x1080' : all[0] ? `${all[0].width}x${all[0].height}` : 'custom';
    $('ds-gpu').textContent = '';
    dsFortnite = !!d.fortnite;
    dsRates = d.rates || {};
    dsCurHz = c.hz > 1 ? c.hz : 0;
    dsFillHz();
    $('ds-w').max = dsNative.width; $('ds-h').max = dsNative.height;
    if (!$('ds-w').value) { $('ds-w').value = Math.round(dsNative.height * 4 / 3 / 2) * 2; $('ds-h').value = dsNative.height; }
    $('ds-custom').hidden = $('ds-mode').value !== 'custom';
    $('ds-apply').disabled = false;
    $('ds-apply').textContent = 'Aplicar';
  }
  function dsConfirm(show) {
    clearInterval(dsTimer);
    $('ds-confirm').hidden = !show;
    if (!show) return;
    let s = 15; $('ds-count').textContent = s;
    dsTimer = setInterval(() => {
      s -= 1; $('ds-count').textContent = s;
      if (s <= 0) { dsConfirm(false); send({ cmd: 'displayRestore' }); }
    }, 1000);
  }
  $('ds-mode').addEventListener('change', () => { $('ds-custom').hidden = $('ds-mode').value !== 'custom'; dsFillHz(); });
  $('ds-w').addEventListener('change', dsFillHz);
  $('ds-h').addEventListener('change', dsFillHz);
  $('ds-apply').addEventListener('click', () => {
    const v = $('ds-mode').value;
    const [w, h] = v === 'custom' ? [Math.round(+$('ds-w').value), Math.round(+$('ds-h').value)] : v.split('x').map(Number);
    if (!(w >= 640 && h >= 480) || (dsNative && (w > dsNative.width || h > dsNative.height))) {
      $('ds-result').textContent = dsNative ? `Pon un tamaño entre 640 × 480 y ${dsRes(dsNative)}.` : 'Pon un tamaño válido.';
      $('ds-result').classList.add('bad'); return;
    }
    $('ds-result').textContent = '';
    busyBtn($('ds-apply'), true, 'Cambiando…');
    send({ cmd: 'displayStretch', w, h, hz: +$('ds-hz').value || 0, games: dsFortnite && $('ds-games').checked });
  });
  $('ds-restore').addEventListener('click', () => { dsConfirm(false); send({ cmd: 'displayRestore' }); });
  $('ds-undo').addEventListener('click', () => { dsConfirm(false); send({ cmd: 'displayRestore' }); });
  $('ds-keep').addEventListener('click', () => { dsConfirm(false); send({ cmd: 'displayKeep' }); $('ds-result').textContent = 'Listo. «Volver a la normal» la deja como estaba.'; $('ds-result').classList.remove('bad'); });

  // Cada sección carga sus datos al abrirla. Si desde entonces se cambió algo (en otra sección, o fuera de Vigia
  // mientras la ventana estaba oculta), se vuelven a leer al volver a ella. Escanear discos o almacenamiento solo la primera vez.
  const loaded = new Map();
  let changes = 0;
  const changed = () => { changes += 1; };
  const REREAD = new Set(['net', 'storage', 'diag', 'sug', 'mem', 'tweaks', 'apps', 'simple', 'tools', 'startup', 'games', 'backups']);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') changed(); });
  document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.view;
    send({ cmd: 'uso', vista: v });
    if (v === 'drivers') { drvEnter(); return; }
    if (v === 'net') netEnter();
    if (loaded.has(v) && (loaded.get(v) === changes || !REREAD.has(v))) return;
    const again = loaded.has(v);
    loaded.set(v, changes);
    if (v === 'simple' && again && $('sm-ask').hidden) return;   // modo simple corriendo o terminado: no se toca
    if (v === 'health') $('h-scan').click();
    else if (v === 'net') { send({ cmd: 'netRead' }); send({ cmd: 'tweaksList' }); }
    else if (v === 'diag') $('d-run').click();
    else if (v === 'sug') { if (!sugDone || again) $('s-run').click(); }
    else if (v === 'storage') { if (!targets.length) $('scan').click(); send({ cmd: 'optStatus', analyze: false }); }
    else if (v === 'mem') send({ cmd: 'settingsGet' });
    else if (v === 'tweaks') { ppMsg = null; send({ cmd: 'tweaksList' }); send({ cmd: 'plansGet' }); }
    else if (v === 'apps') { if (!apBusy) { busyBtn($('ap-scan'), true, 'Analizando…'); send({ cmd: 'appsScan', force: again }); } }
    else if (v === 'simple') { if (bloat.length) smApps(); else send({ cmd: 'bloatList' }); }
    else if (v === 'bios') biosStart();
    else if (v === 'hw') send({ cmd: 'hwGet' });
    else if (v === 'iso' && !usbBusy) send({ cmd: 'usbList' });
    else if (v === 'tools') send({ cmd: 'toolsList' });
    else if (v === 'startup') send({ cmd: 'startupList' });
    else if (v === 'games') { send({ cmd: 'gamesGet' }); send({ cmd: 'displayStatus' }); send({ cmd: 'nvGet' }); }
    else if (v === 'backups') send({ cmd: 'backupsList' });
    else if (v === 'support') send({ cmd: 'supportGet' });
  }));
  // ---------- modo simple ----------
  const SM_Q = [
    { k: 'games', q: '¿Juegas en esta PC?', h: 'Prioridad para juegos, GPU potente, modo juego y ratón sin aceleración.', def: true },
    { k: 'printer', q: '¿Usas impresora o «Imprimir a PDF»?', h: 'Si dices que no, se apaga la cola de impresión.', def: true },
    { k: 'xbox', q: '¿Usas Xbox, Game Pass o la barra Win+G?', h: 'Si no, se quitan las apps de Xbox y la grabación de fondo.', def: true },
    { k: 'laptop', q: '¿Es una laptop que usas con batería?', h: 'Si es laptop, Vigia no toca nada que gaste más batería.', def: false },
    { k: 'clean', q: '¿Borrar archivos temporales?', h: 'Solo temporales de más de 24 horas. Lo que esté en uso se salta.', def: true },
    { k: 'memAuto', q: '¿Liberar la memoria sola cuando quede muy poca?', h: 'Solo si queda menos de 2 GB libre y nunca con un juego abierto.', def: false },
    { k: 'wallpaper', q: '¿Poner el fondo de VigiaOS en tu escritorio?', h: 'Si dices que no, tu fondo de pantalla se queda como está.', def: false },
  ];
  // transparencias, animaciones, telemetría y anuncios ya no van en una pregunta suelta: salen uno por uno abajo
  const smAns = { visual: true, privacy: true, ...Object.fromEntries(SM_Q.map((x) => [x.k, x.def])) };
  const smKeep = new Set();
  // todo Ajustes sale como Sí / No con lo recomendado ya marcado; aquí solo lo que el usuario cambió con un clic
  const smPick = new Map(); let smChoices = [];
  let smAppsDrawn = false, smTimer = 0, smStages = [];
  // se manda lo que hay que quitar (lo que el usuario desmarcó), nunca lo que se conserva: si la lista no llegó a
  // dibujarse, no se quita nada
  const smAnswers = () => ({ ...smAns, removeApps: smAppsDrawn ? bloat.filter((a) => a.installed && !a.blocked && !SM_XBOX.includes(a.id) && !smKeep.has(a.id)).map((a) => a.id) : [], skip: smChoices.filter((c) => c.on && smPick.get(c.id) === false).map((c) => c.id),
    extra: smChoices.filter((c) => !c.on && smPick.get(c.id) === true).map((c) => c.id) });
  const smAskPlan = () => { clearTimeout(smTimer); smTimer = setTimeout(() => send({ cmd: 'simplePlan', answers: smAnswers() }), 150); };
  // una pregunta con Sí / No (las de arriba y cada ajuste que se propone usan la misma)
  function smCard(q, hint, on, pick, more) {
    const d = document.createElement('div'); d.className = 'sm-q';
    const b = document.createElement('b'); b.textContent = q;
    const h = document.createElement('span'); h.textContent = hint;
    if (more) h.append(...more);
    const seg = document.createElement('div'); seg.className = 'seg'; seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', q);
    for (const [label, val] of [['Sí', true], ['No', false]]) {
      const o = document.createElement('button'); o.type = 'button'; o.setAttribute('role', 'radio'); o.textContent = label;
      o.setAttribute('aria-checked', String(on === val));
      o.addEventListener('click', () => { seg.querySelectorAll('button').forEach((n) => n.setAttribute('aria-checked', String(n === o))); pick(val); });
      seg.append(o);
    }
    d.append(b, seg, h); return d;   // título y Sí / No en la misma línea; la explicación debajo, a todo el ancho
  }
  (function smDraw() {
    const box = $('sm-qs');
    box.insertBefore(el('h2', 'sm-sec', 'Sobre tu PC'), $('sm-twlist'));
    for (const x of SM_Q) box.insertBefore(smCard(x.q, x.h, smAns[x.k], (val) => { smAns[x.k] = val; smAskPlan(); }), $('sm-twlist'));
  })();
  const SM_XBOX = ['Microsoft.GamingApp', 'Microsoft.XboxGamingOverlay', 'Microsoft.XboxApp'];
  function smApps() {
    const list = bloat.filter((a) => a.installed && !a.blocked && !SM_XBOX.includes(a.id));
    const box = $('sm-applist'); box.textContent = '';
    $('view-simple').querySelector('.sm-apps').hidden = !list.length;   // sin apps de más: ni se muestra
    if (!list.length) { smAskPlan(); return; }
    // ninguna app se quita si no la marcas tú
    if (!smAppsDrawn) { list.forEach((a) => smKeep.add(a.id)); smAppsDrawn = true; }
    for (const a of list) {
      const l = document.createElement('label'); l.className = 'chk';
      const c = document.createElement('input'); c.type = 'checkbox'; c.checked = smKeep.has(a.id);
      c.addEventListener('change', () => { if (c.checked) smKeep.add(a.id); else smKeep.delete(a.id); smAskPlan(); });
      const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = a.name; t.append(b);
      l.append(c, t); box.append(l);
    }
    smAskPlan();
  }
  function smPlan(p) {
    const n = p.changes;
    // qué se va a cambiar, con nombre, si son pocos (el mismo nombre que en Ajustes)
    const named = p.names || [];
    $('sm-count').textContent = !n ? (p.done ? 'Ya está todo optimizado según tus respuestas. Igual puedes limpiar y liberar memoria.' : 'No marcaste ningún cambio. Igual puedes limpiar y liberar memoria.')
      : n === 1 && named.length ? `Se hará 1 cambio: ${named[0]}. Con copia de seguridad antes.`
      : n <= 3 && named.length ? `Se harán ${n} cambios: ${named.join(', ')}. Con copia de seguridad antes.`
      : n === 1 ? 'Se hará 1 cambio, con copia de seguridad antes.' : `Se harán ${n} cambios, con copia de seguridad antes.`;
    $('sm-go').disabled = false;
    smStages = p.stages;
    // todo Ajustes como preguntas Sí / No, por grupos; viene marcado lo recomendado y se aplica con un solo botón
    const ch = smChoices = p.choices || [], box = $('sm-twlist');
    box.hidden = !ch.length;
    const head = el('div', 'sm-twhead'), txt = el('div', 'sm-twtext');
    txt.append(el('h2', 'sm-sec', 'Ajustes de Windows'),
      el('p', 'note', 'Ya viene marcado lo recomendado para tu PC. Cambia lo que quieras y dale a «Optimizar todo».'));
    if (p.done) txt.append(el('p', 'note', p.done === 1 ? `${p.done} ajuste ya está puesto; se cambian en Ajustes.` : `${p.done} ajustes ya están puestos; se cambian en Ajustes.`));
    // «volver a lo recomendado» solo se ve si cambiaste algo: apagado y a la vista era ruido
    const reset = el('button', 'btn', 'Marcar lo recomendado'); reset.type = 'button'; reset.disabled = reset.hidden = !smPick.size;
    reset.addEventListener('click', () => { smPick.clear(); smAskPlan(); });
    head.append(txt, reset);
    const out = [head];
    for (const g of [...new Set(ch.map((c) => c.group))]) {
      out.push(el('h3', 'sm-group', g));
      for (const c of ch.filter((x) => x.group === g)) {
        const yes = smPick.has(c.id) ? smPick.get(c.id) : c.on;
        const more = [];
        if (c.on) more.push(' ', el('em', 'st-recommended', 'recomendado'));
        if (c.ask) more.push(el('small', 'sm-ask', `Lo que cambia: ${c.ask}`));
        if (c.reboot) more.push(el('small', 'sm-ask', 'pide reiniciar'));
        out.push(smCard(c.title, c.detail, yes, (v) => {
          if (v === c.on) smPick.delete(c.id); else smPick.set(c.id, v);
          const pair = v && twExclusivePairs.find(ids => ids.includes(c.id));
          if (pair) {
            for (const other of ch.filter(x => x.id !== c.id && pair.includes(x.id))) {
              if (other.on) smPick.set(other.id, false); else smPick.delete(other.id);
            }
            smPlan(p); // el opuesto vuelve a «No» también en pantalla, antes de pedir el plan nuevo
          }
          smAskPlan();
        }, more));
      }
    }
    box.replaceChildren(...out);
  }
  const SM_CHECK = '<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.6 3.6"/></svg>';
  const SM_HALF = '<svg viewBox="0 0 12 12"><path d="M6 2.6v4.2M6 9.2v.1"/></svg>';
  $('sm-go').addEventListener('click', () => {
    $('sm-go').disabled = true;
    $('sm-ask').hidden = true; $('sm-done').hidden = true; $('sm-run').hidden = false;
    $('sm-reboot').hidden = true; $('sm-now').hidden = false;
    $('sm-ring').classList.remove('done'); $('sm-title').textContent = 'Optimizando…'; $('sm-now').textContent = 'No apagues el PC. Puedes seguir usándolo.';
    smSetPct(0);
    const ol = $('sm-stages'); ol.textContent = '';
    for (const st of smStages) {
      const li = document.createElement('li'); li.dataset.id = st.id;
      const i = document.createElement('i'); i.innerHTML = SM_CHECK;
      const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = st.title; const sm = document.createElement('small');
      const n = st.tweaks.length + st.apps.length; if (n) sm.textContent = plural(n, 'cambio', 'cambios');
      t.append(b, sm); li.append(i, t); ol.append(li);
    }
    send({ cmd: 'simpleRun', answers: smAnswers() });
  });
  let smPctNow = 0, smRaf = 0;
  function smSetPct(v) {
    $('sm-arc').style.strokeDashoffset = String(326.7 * (1 - v / 100));
    cancelAnimationFrame(smRaf);
    const from = smPctNow, t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, (t - t0) / 600); smPctNow = Math.round(from + (v - from) * (1 - (1 - k) ** 3)); $('sm-pct').textContent = smPctNow; if (k < 1) smRaf = requestAnimationFrame(tick); };
    smRaf = requestAnimationFrame(tick);
  }
  function smStep(st) {
    const li = $('sm-stages').children[st.index]; if (!li) return;
    li.className = st.state;
    if (st.state === 'warn') li.querySelector('i').innerHTML = SM_HALF;
    if (st.detail) li.querySelector('small').textContent = st.detail;
    if (st.state === 'run') $('sm-now').textContent = `${li.querySelector('b').textContent}…`;
    const total = $('sm-stages').children.length;
    smSetPct(Math.round(((st.state === 'run' ? st.index + 0.3 : st.index + 1) / total) * 100));
  }
  function smDone(r) {
    smSetPct(100); $('sm-ring').classList.add('done');
    const half = r.failed || $('sm-stages').querySelector('li.warn');
    $('sm-title').textContent = half ? 'Listo, con avisos' : 'Listo';
    $('sm-now').textContent = 'Todo hizo efecto ya.';
    $('sm-now').hidden = !!(r.needsReboot || r.applied || r.appsRemoved);   // si falta reiniciar, lo dice el recuadro de abajo
    const parts = [];
    if (r.applied) parts.push(plural(r.applied, 'ajuste puesto', 'ajustes puestos'));
    if (r.appsRemoved) parts.push(plural(r.appsRemoved, 'app quitada', 'apps quitadas'));
    if (r.cleanedMb >= 1) parts.push(r.cleanedMb >= 1024 ? `${(r.cleanedMb / 1024).toFixed(1)} GB de temporales borrados` : `${Math.round(r.cleanedMb)} MB de temporales borrados`);
    if (r.freedMb >= 1) parts.push(r.freedMb >= 1024 ? `${(r.freedMb / 1024).toFixed(1)} GB de caché en espera soltados` : `${Math.round(r.freedMb)} MB de caché en espera soltados`);
    $('sm-done-title').textContent = r.failed ? `${plural(r.failed, 'cosa no se pudo', 'cosas no se pudieron')} hacer` : 'Tu PC quedó optimizada';
    $('sm-done-line').textContent = (parts.length ? parts.join(' · ') + '. ' : '') + 'Si algo no te gusta, en Copias tienes «Volver a como estaba».';
    const ul = $('sm-problems'); ul.textContent = ''; ul.hidden = !r.problems.length;
    for (const p of r.problems.slice(0, 8)) { const li = document.createElement('li'); li.textContent = p; ul.append(li); }
    // reiniciar ahora o después: lo decide el usuario, Vigia nunca reinicia sola
    const boot = !!(r.needsReboot || r.applied || r.appsRemoved);
    $('sm-reboot').hidden = !boot;
    if (boot) {
      $('sm-reboot-t').textContent = 'Para que todos los cambios hagan efecto hay que reiniciar el PC. Guarda lo que tengas abierto antes.';
      $('sm-reboot-now').textContent = 'Reiniciar ahora'; $('sm-reboot-now').hidden = false; $('sm-reboot-now').disabled = false;
      $('sm-reboot-later').textContent = 'Después'; $('sm-reboot-later').hidden = false; smRebootOn = false;
    }
    $('sm-speed').hidden = !(r.applied || r.appsRemoved);
    $('sm-done').hidden = false;
    changed();
  }
  let smRebootOn = false;
  $('sm-speed').addEventListener('click', () => { hwTab = 'bench'; goView('hw'); });
  $('sm-reboot-now').addEventListener('click', () => {
    if (smRebootOn) return;
    $('sm-reboot-now').disabled = true; send({ cmd: 'rebootNow' });
  });
  $('sm-reboot-later').addEventListener('click', () => {
    if (smRebootOn) { send({ cmd: 'rebootCancel' }); return; }
    $('sm-reboot-t').textContent = 'Listo. Reinicia cuando te convenga: hasta entonces algunos cambios no se notan.';
    $('sm-reboot-now').hidden = true; $('sm-reboot-later').hidden = true;
  });
  function smReboot(s) {
    smRebootOn = !!s.on;
    $('sm-reboot-now').disabled = smRebootOn; $('sm-reboot-now').hidden = smRebootOn;
    $('sm-reboot-t').textContent = smRebootOn ? 'El PC se reinicia en 20 segundos.' : 'Reinicio cancelado. Reinicia cuando te convenga.';
    $('sm-reboot-later').textContent = smRebootOn ? 'Cancelar reinicio' : 'Después';
    if (!smRebootOn) { $('sm-reboot-now').hidden = true; $('sm-reboot-later').hidden = true; }
  }
  $('sm-again').addEventListener('click', () => { $('sm-run').hidden = true; $('sm-done').hidden = true; $('sm-ask').hidden = false; send({ cmd: 'bloatList' }); });
  $('sm-backups').addEventListener('click', () => document.querySelector('.nav[data-view="backups"]').click());

  // ---------- lo que más consume ----------
  const prKind = { game: 'juego', windows: 'Windows', background: 'sin ventana' };
  const PR_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const PR_FOLDER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5h6l2 2.5h10v9.5H3z"/></svg>';
  const PR_LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10.5V8a5 5 0 0 1 10 0v2.5M5.5 10.5h13v9h-13z"/></svg>';
  // La x pide confirmación sin perder el icono: primer toque la convierte en «¿Seguro?», y a los 8 s vuelve.
  // Solo una fila armada a la vez: si armas otra, la de antes se desarma (si no, quedan dos trampas abiertas).
  let prArmed = null;
  function prArm(b, armedText, onGo) {
    let t = 0;
    const icon = b.innerHTML, title = b.title;
    const disarm = () => {
      if (prArmed === b) prArmed = null;
      clearTimeout(t); b.innerHTML = icon; b.title = title; b.classList.remove('primary', 'pr-armed');
    };
    b.prDisarm = disarm;
    b.addEventListener('click', () => {
      if (prArmed !== b) {
        if (prArmed && prArmed.prDisarm) prArmed.prDisarm();
        prArmed = b; b.textContent = armedText; b.title = armedText;
        b.classList.add('primary', 'pr-armed');
        t = setTimeout(disarm, 8000);
        return;
      }
      clearTimeout(t); prArmed = null; prLetPass(); onGo();
    });
  }
  // La tabla se rehacía entera cada segundo y las filas se reordenan por consumo: el botón se movía
  // debajo del cursor justo cuando ibas a darle. Con el ratón (o el foco) dentro, las filas se quedan
  // quietas y solo se refrescan las cifras; el orden nuevo entra cuando sales.
  let prHold = false, prPend = null, prFlush = false, prFlushT = 0;
  const prCells = new Map();
  // tras confirmar un cierre sí interesa ver la lista moverse (el programa se va), pero solo un momento
  function prLetPass() { prFlush = true; clearTimeout(prFlushT); prFlushT = setTimeout(() => { prFlush = false; }, 2000); }
  function prQuiet() { return (prHold || prArmed) && !prFlush; }
  function renderProcs(v) {
    if (!v.top.length) return;
    if (prQuiet() && prCells.size) { prPend = v; prNumbers(v); prHead(v); return; }
    prPend = null;
    prPaint(v);
  }
  // refresca solo las cifras de las filas que ya están, sin tocar el orden ni los botones
  function prNumbers(v) {
    for (const r of v.top) {
      const c = prCells.get(r.exe);
      if (!c) continue;
      c.cpu.textContent = `${fmt(r.cpu, 1)} %`;
      c.avg.textContent = v.seconds >= 10 ? `${fmt(r.cpuAvg, 1)} %` : '…';
      c.ram.textContent = r.ramGb >= 1 ? `${fmt(r.ramGb, 1)} GB` : `${Math.round(r.ramGb * 1024)} MB`;
      c.tr.classList.toggle('warn', r.level === 'warn');
    }
  }
  function prHead(v) {
    $('pr-sub').textContent = v.game ? `Jugando ${v.game}: el consumo alto ahí es normal, no se marca.` : '';
    const warn = v.top.filter((r) => r.level === 'warn');
    $('pr-alert').hidden = !warn.length;
    if (warn.length) $('pr-alert').textContent = warn.length === 1 ? `${warn[0].name} está consumiendo más de lo normal.` : `${warn.length} programas están consumiendo más de lo normal.`;
  }
  function prPaint(v) {
    const tb = $('pr-rows');
    prCells.clear();
    prHead(v);
    tb.textContent = '';
    for (const r of v.top) {
      const tr = document.createElement('tr'); if (r.level === 'warn') tr.className = 'warn';
      const n = document.createElement('td'); const b = document.createElement('b'); b.textContent = r.name; n.append(b);
      if (r.count > 1) n.append(` ×${r.count}`);
      if (prKind[r.kind]) { const g = document.createElement('span'); g.className = 'pr-tag'; g.textContent = prKind[r.kind]; n.append(g); }
      if (r.why && (r.level === 'warn' || r.kind !== 'app')) { const w = document.createElement('small'); w.textContent = r.why; n.append(w); }
      const c = document.createElement('td'); c.className = 'num'; c.textContent = `${fmt(r.cpu, 1)} %`;
      const a = document.createElement('td'); a.className = 'num'; a.textContent = v.seconds >= 10 ? `${fmt(r.cpuAvg, 1)} %` : '…';
      const m = document.createElement('td'); m.className = 'num'; m.textContent = r.ramGb >= 1 ? `${fmt(r.ramGb, 1)} GB` : `${Math.round(r.ramGb * 1024)} MB`;
      const act = document.createElement('td'); act.className = 'pr-acts';
      if (r.path) {
        const o = el('button'); o.classList.add('btn', 'ico'); o.innerHTML = PR_FOLDER;
        o.title = `${window.vigiaI18n.t('Ubicación')}: ${r.path}`; o.setAttribute('aria-label', window.vigiaI18n.t('Ubicación'));
        o.addEventListener('click', () => send({ cmd: 'procReveal', exe: r.exe })); act.append(o);
      }
      if (r.canClose) {
        const k = el('button'); k.classList.add('btn', 'ico'); k.innerHTML = PR_X;
        k.title = window.vigiaI18n.t('Cerrar'); k.setAttribute('aria-label', window.vigiaI18n.t('Cerrar'));
        prArm(k, window.vigiaI18n.t(r.kind === 'game' ? '¿Cerrar el juego? Pulsa otra vez' : '¿Seguro?'), () => {
          busyBtn(k, true, window.vigiaI18n.t('Cerrando…')); send({ cmd: 'procClose', exe: r.exe });
        });
        act.append(k);
      } else {
        // hueco del mismo tamaño, con un candado en vez de una x apagada: una x gris parece un botón roto
        // y se intenta pulsar igual.  Así la carpeta no baila de sitio y al pasar por encima dice por qué.
        const g = el('span'); g.classList.add('pr-lock'); g.innerHTML = PR_LOCK;
        g.title = window.vigiaI18n.t('Windows lo necesita: esto no se cierra desde aquí');
        act.append(g);
      }
      tr.append(n, c, a, m, act); tb.append(tr);
      prCells.set(r.exe, { tr, cpu: c, avg: a, ram: m });
    }
  }
  // con el ratón o el teclado dentro de la tabla, las filas no se mueven; al salir entra lo último que llegó
  (() => {
    const box = $('pr-rows').closest('table') || $('pr-rows');
    const quedate = () => { prHold = true; };
    const suelta = () => {
      prHold = false;
      if (prArmed && prArmed.prDisarm) prArmed.prDisarm();
      if (prPend) { const v = prPend; prPend = null; prPaint(v); }
    };
    box.addEventListener('mouseenter', quedate);
    box.addEventListener('mouseleave', suelta);
    box.addEventListener('focusin', quedate);
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) suelta(); });
  })();
  const prWatch = () => send({ cmd: 'procWatch', on: !$('view-monitor').hidden });
  document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', prWatch));
  prWatch();

  // cualquier «Leyendo…», «Escaneando…» lleva el anillo de carga
  const markLoading = (root) => root.querySelectorAll?.('.empty').forEach((e) => e.classList.toggle('loading', /…\s*$/.test(e.textContent)));
  markLoading(document);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.classList.contains('empty')) markLoading(n.parentNode); else markLoading(n); } })
    .observe(document.body, { childList: true, subtree: true });

  // para --snap: abrir una sección
  // 'opt-run' = abrir Optimizar y lanzar la primera unidad (prueba de extremo a extremo)
  window.vigiaSnap = (spec) => {
    const [v, lang, dbg] = spec.split('@');   // 'settings@en' = Configuración en inglés; 'settings@en@dbg' añade el diagnóstico
    if (lang) window.vigiaI18n.set(lang);
    if (v === 'ask') { document.querySelector('.nav[data-view="iso"]')?.click(); setTimeout(() => ask('¿Seguro?', `Se va a borrar todo lo que tiene ${'Kingston DataTraveler 3.0'} (${gb(15472000000)}). No se puede recuperar.`, 'Borrar y pasar'), 1500); return; }
    if (lang && dbg) setTimeout(() => {   // diagnóstico de idioma en la captura
      const I = window.vigiaI18n, left = [];
      const it = document.createTreeWalker(document.querySelector('.view:not([hidden])') || document.body, NodeFilter.SHOW_TEXT);
      for (let n = it.nextNode(); n; n = it.nextNode()) { const s = n.nodeValue.trim(); if (s && I.t(s) !== s) left.push(s.slice(0, 30) + ' ' + I.debug(n).slice(0, 80) + ' ' + n.parentElement.closest('[translate]')?.tagName); }
      const pre = document.createElement('pre'); pre.setAttribute('translate', 'no');
      pre.textContent = 'I18N ' + JSON.stringify({ lang: I.lang, errors: I.errors, left: left.slice(0, 15) });
      (document.querySelector('.view:not([hidden])') || document.body).append(pre);
    }, 9000);
    if (v === 'welcome') { tourStart(true); return; }
    if (v.startsWith('tour')) { tourFrom = 'monitor'; tourShow(Number(v.split('-')[1] || 1) - 1); return; }
    const [page, anchor] = v.split('#');   // 'pagina#ancla' = abrir la página y bajar hasta esa parte
    const [view, act] = page.split('-');
    if (view === 'hw' && act === 'bench') hwTab = 'bench';   // 'hw-bench' = Equipo › Velocidad
    document.querySelector(`.nav[data-view="${view}"]`)?.click();
    if (anchor) setTimeout(() => $(anchor)?.scrollIntoView(), 2500);
    if (act === 'run' && view === 'storage') setTimeout(() => document.querySelector('.vol .btn')?.click(), 2500);
    if (act === 'run' && view === 'mem') setTimeout(() => $('m-free').click(), 2500);
    if (act === 'excl') setTimeout(() => { document.querySelector('.excluded').open = true; }, 500);
    if (act === 'sec' && view === 'diag') send({ cmd: 'secGet' });   // solo lectura
    if (act === 'all' && view === 'tweaks') setTimeout(() => document.querySelectorAll('.view:not([hidden]) details').forEach((d) => { d.open = true; }), 2500);
    // 'simple-demo' / 'simple-done': solo para capturas; pinta el progreso sin mandar nada al backend
    if (view === 'simple' && (act === 'demo' || act === 'done')) setTimeout(() => {
      $('sm-ask').hidden = true; $('sm-run').hidden = false;
      const ol = $('sm-stages'); ol.textContent = '';
      for (const st of smStages) { const li = document.createElement('li'); const i = document.createElement('i'); i.innerHTML = SM_CHECK; const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = st.title; t.append(b, document.createElement('small')); li.append(i, t); ol.append(li); }
      const upto = act === 'done' ? smStages.length : 4;
      for (let k = 0; k < upto; k++) smStep({ index: k, state: k === 2 ? 'warn' : 'ok', detail: k === 2 ? '5 de 6 listos.' : 'Hecho.' });
      if (act === 'demo') smStep({ index: 4, state: 'run' });
      else smDone({ failed: 0, applied: 18, appsRemoved: 3, cleanedMb: 1450, freedMb: 2200, needsReboot: true, problems: [] });
    }, 2500);
    // 'simple-choices': para capturas; pinta la lista de ajustes con datos de ejemplo
    if (view === 'simple' && act === 'choices') setTimeout(() => smPlan({ changes: 3, names: ['Servicios de Xbox', 'Windows Update no reinicia con la sesión abierta', 'Apagar la hibernación'], stages: smStages, choices: [
      { id: 'smb1-off', title: 'Apagar el servidor SMB1 (compartir archivos antiguo)', detail: 'Protocolo de los 90 que usó WannaCry. Este ajuste apaga el servidor SMB1; el cliente es parte del componente «Compatibilidad con SMB 1.0/CIFS» de Windows y Vigia te dice si sigue instalado. Solo lo necesitan NAS o impresoras muy viejas.' },
      { id: 'update-control', title: 'Windows Update no reinicia con la sesión abierta', detail: 'Windows espera a que cierres sesión para reiniciar tras una actualización. Las actualizaciones (también las de drivers) siguen llegando igual.' },
      { id: 'hibernate-off', title: 'Apagar la hibernación', detail: 'Borra hiberfil.sys (ocupa casi lo mismo que tu RAM en C:). También desactiva el inicio rápido.' }] }) ?? $('sm-twlist').scrollIntoView({ block: 'center' }), 4000);
  };

  // ---------- actualizaciones (las instala Puente) ----------
  let upAsked = false, upBusy = false, upInfo = null;
  function renderUpdate(u) {
    const asked = upAsked;   // la buscaste tú en Configuración: la versión nueva ya sale ahí, sin abrir Novedades
    upInfo = u; upBusy = false;
    $('st-ver').textContent = `Tienes la versión ${u.current}`;
    busyBtn($('st-check'), false, 'Buscar actualizaciones');
    busyBtn($('st-run'), false, 'Actualizar ahora');
    if (u.available) {
      $('st-new').hidden = false;
      $('st-new-title').textContent = `Versión nueva: ${u.latest}`;
      const nw = upNews(u);   // en el idioma de la app si la release trae novedades.json; si no, sus notas
      $('st-notes').textContent = nw?.items.length ? nw.items.map((i) => '• ' + i.text).join('\n') : (u.notes || '').trim();
      $('st-state').textContent = u.error || 'Se cierra un momento y vuelve a abrir ya actualizada.';
      $('st-state').classList.toggle('bad', !!u.error);
    } else {
      $('st-new').hidden = true;
      if (upAsked) {
        $('st-state').textContent = u.error ? `No pude mirar si hay versión nueva: ${u.error}` : `Estás en la última versión (${u.current}).`;
        $('st-state').classList.toggle('bad', !!u.error);
      }
    }
    upAsked = false; clearTimeout(upWatch);
    renderNews();
    if (u.available && !upBusy) {
      if (u.open) {   // tocó el aviso de Windows: Novedades con «Actualizar», aunque ya se hubiera enseñado
        upPending = null;
        try { localStorage.setItem('vigia-upd-shown', u.latest); } catch { /* sin almacenamiento */ }
        setNewsOpen(true);
      } else announceUpdate(u.latest, asked);
    }
  }
  // cambias el idioma con una versión nueva en Novedades: su texto pasa al idioma nuevo sin esperar otra consulta
  window.addEventListener('vigia-lang', () => {
    const nw = upInfo?.available ? upNews(upInfo) : null;
    if (!nw?.items.length) return;
    $('st-notes').textContent = nw.items.map((i) => '• ' + i.text).join('\n');
    renderNews();
  });
  // si la respuesta no llega (Vigia ocupada, red colgada) el botón no se queda en «Buscando…» para siempre
  let upWatch = 0;
  $('st-check').addEventListener('click', () => {
    if (upAsked) return;   // doble clic: una sola consulta
    upAsked = true; busyBtn($('st-check'), true, 'Buscando…'); send({ cmd: 'updateCheck' });
    clearTimeout(upWatch);
    upWatch = setTimeout(() => {
      if (!upAsked) return;
      upAsked = false; busyBtn($('st-check'), false, 'Buscar actualizaciones');
      $('st-state').textContent = 'GitHub no contestó a tiempo. Vuelve a probar en un momento.'; $('st-state').classList.add('bad');
      send({ cmd: 'updateTimeout' });   // que quede en ui.log: antes este corte no dejaba rastro
    }, 90000);
  });
  // Desinstalar: solo en la Vigia instalada. Lo hace su instalador (cierra Vigia, quita la carpeta, accesos, tarea de
  // inicio y, si sabe, los datos). Los cambios en Windows no se deshacen solos: se avisa antes, por si quieres hacerlo.
  let unInfo = {};
  $('st-un-go').addEventListener('click', async () => {
    const purge = !!unInfo.purge;
    const ok = await ask('¿Desinstalar Vigia?',
      purge ? 'Se borran la app, su carpeta, tus ajustes y las copias de seguridad. Los cambios que hizo en Windows se quedan: si quieres deshacerlos, hazlo antes en Copias de seguridad.'
        : 'Se borran la app y su carpeta. Tus ajustes y copias se quedan. Los cambios que hizo en Windows también se quedan.',
      'Desinstalar');
    if (!ok) return;
    busyBtn($('st-un-go'), true, 'Desinstalando…'); $('st-un-msg').textContent = '';
    send({ cmd: 'uninstall', purge });
  });
  $('st-report').addEventListener('click', () => { busyBtn($('st-report'), true, 'Preparando…'); $('st-report-msg').textContent = ''; send({ cmd: 'supportReport' }); });
  const runUpdate = () => { upBusy = true; busyBtn($('st-run'), true, 'Preparando…'); renderNews(); send({ cmd: 'updateRun' }); };
  $('st-run').addEventListener('click', runUpdate);

  // ---------- novedades ----------
  // Cada versión es una fila, como un chat: las que no has leído van en negrita con su contador. Al abrirla
  // se marca como leída y muestra sus cambios con la etiqueta Nuevo, Mejora o Arreglo. El historial viene con
  // la app (changelog.json); si hay una versión nueva, va arriba con sus notas y el botón para actualizar.
  const NEWS_TAG = { nuevo: 'Nuevo', mejora: 'Mejora', arreglo: 'Arreglo' };
  let newsList = [], newsOpen = new Set(), newsRead = null;
  const vnum = (v) => String(v || '0').split('.').map(Number);
  const newer = (a, b) => { const x = vnum(a), y = vnum(b); for (let k = 0; k < 3; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) > (y[k] || 0); return false; };
  const curVer = () => upInfo?.current || '';
  // novedades.json de la versión nueva (lo baja Vigia con la consulta): su título y cambios en el idioma de la app.
  // Las notas de la release van en español; sin este archivo (versiones viejas) se usan ellas, como antes.
  function upNews(u) {
    if (!u?.news) return null;
    try {
      const j = JSON.parse(u.news), e = j[window.vigiaI18n?.lang || 'es'] || j.es;
      if (!e || !Array.isArray(e.items)) return null;
      const items = e.items.filter((i) => i && typeof i.text === 'string' && i.text.trim()).slice(0, 12)
        .map((i) => ({ type: ['nuevo', 'mejora', 'arreglo'].includes(i.type) ? i.type : 'mejora', text: i.text.trim() }));
      return { title: typeof e.title === 'string' ? e.title.trim() : '', items };
    } catch { return null; }
  }
  function parseNotes(md) {
    let lines = String(md || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const bullets = lines.filter((l) => /^[-*] /.test(l));
    lines = bullets.length ? bullets : lines.filter((l) => !/:$/.test(l)).flatMap((l) => l.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ«])/));
    return lines.map((l) => {
      let t = l.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
      let type;
      const m = t.match(/^(nuevo|nueva|mejora|arreglo|arreglado|fix|new)\s*[:·-]\s*/i);
      if (m) { type = /^mejora/i.test(m[1]) ? 'mejora' : /^(arregl|fix)/i.test(m[1]) ? 'arreglo' : 'nuevo'; t = t.slice(m[0].length); }
      else type = /ya no|arregl|corrig|fallaba|no avisaba/i.test(t) ? 'arreglo' : /^(nuev|ahora puedes)/i.test(t) ? 'nuevo' : 'mejora';
      return { type, text: t.charAt(0).toUpperCase() + t.slice(1) };
    }).filter((i) => i.text).slice(0, 12);
  }
  function newsAll() {
    const cur = curVer();
    let list = cur ? newsList.filter((e) => !newer(e.version, cur)) : newsList.slice();
    if (upInfo?.available && upInfo.latest && !list.some((e) => e.version === upInfo.latest))
    {
      const nw = upNews(upInfo);
      list = [{ version: upInfo.latest, date: '', title: nw?.title || 'Versión nueva disponible', items: nw?.items.length ? nw.items : parseNotes(upInfo.notes), available: true }, ...list];
    }
    return list;
  }
  function loadRead(list) {
    if (newsRead) return;
    try { newsRead = JSON.parse(localStorage.getItem('vigia-news-read') || 'null'); } catch { newsRead = null; }
    if (!Array.isArray(newsRead)) {   // primera vez: lo viejo cuenta como leído; solo la versión instalada queda nueva
      newsRead = list.filter((e) => e.version !== curVer() && !e.available).map((e) => e.version);
      saveRead();
    }
  }
  function saveRead() { try { localStorage.setItem('vigia-news-read', JSON.stringify(newsRead.slice(-40))); } catch { /* sin almacenamiento */ } }
  function newsWhen(e) {
    if (e.available) return 'Disponible';
    if (e.version === curVer()) return 'Instalada';
    if (!e.date) return '';
    const [, m, d] = e.date.split('-').map(Number);   // a mano: así no depende de los idiomas que traiga WebView2
    const MON = { es: 'ene feb mar abr may jun jul ago sept oct nov dic', en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec', pt: 'jan fev mar abr mai jun jul ago set out nov dez', fr: 'janv févr mars avr mai juin juil août sept oct nov déc', de: 'Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez.' };
    const lg = window.vigiaI18n.lang, mm = (MON[lg] || MON.es).split(' ')[m - 1];
    return lg === 'en' ? `${mm} ${d}` : lg === 'de' ? `${d}. ${mm}` : `${d} ${mm}`;
  }
  function renderNews() {
    if (!curVer()) return;
    const list = newsAll(); loadRead(list);
    const unread = (e) => !newsRead.includes(e.version);
    const n = list.filter(unread).length;
    $('news-count').hidden = true;   // sin número: con el punto de «Versión nueva» basta
    const avail = list.find((e) => e.available);
    $('news-btn').classList.toggle('has-update', !!avail);
    $('news-sub').textContent = avail ? `Versión ${avail.version} lista` : `Versión ${curVer()}`;
    $('news-upd').hidden = !avail;
    if (avail) {
      $('news-upd-t').textContent = `Versión ${avail.version} disponible`;
      $('news-upd-s').textContent = upInfo?.error ? upInfo.error : upBusy ? 'Se cierra un momento y vuelve a abrir ya actualizada.' : (upInfo?.size ? `Tienes la ${curVer()} · ${Math.round(upInfo.size / 1048576)} MB` : `Tienes la ${curVer()}`);
      $('news-upd-s').classList.toggle('bad', !!upInfo?.error && !upBusy);
      busyBtn($('news-upd-btn'), upBusy, upBusy ? 'Preparando…' : 'Actualizar');
      $('news-upd-bar').hidden = !upBusy;
    }
    const L = $('news-list');
    if (!list.length) { L.replaceChildren(el('li', 'news-empty', 'Sin novedades por ahora')); return; }
    L.replaceChildren(...list.map((e) => {
      const open = newsOpen.has(e.version), un = unread(e);
      const li = el('li', 'news-row' + (un ? ' unread' : '') + (open ? ' open' : '')); li.dataset.v = e.version;
      const b = el('button', 'news-row-btn'); b.setAttribute('aria-expanded', String(open));
      const main = el('span', 'news-main');
      main.append(el('span', 't', e.title || `Versión ${e.version}`), el('span', 's', open ? `Versión ${e.version}` : (e.items?.[0]?.text || '')));
      const meta = el('span', 'news-meta'); meta.append(el('span', 'when', newsWhen(e)));
      const av = el('span', 'news-av', e.version.split('.').slice(0, 2).join('.')); av.translate = false;
      b.append(av, main, meta); li.append(b);
      if (open) {
        const ul = el('ul', 'news-items');
        (e.items || []).forEach((it) => { const r = el('li'); r.append(el('span', 'news-tag ' + (NEWS_TAG[it.type] ? it.type : 'mejora'), NEWS_TAG[it.type] || 'Mejora'), el('span', null, it.text)); ul.append(r); });
        li.append(ul);
      }
      return li;
    }));
  }
  function markRead(v) { if (!v || !newsRead || newsRead.includes(v)) return; newsRead.push(v); saveRead(); }
  function setNewsOpen(on) {
    const pop = $('news-pop'); pop.hidden = !on; $('news-btn').setAttribute('aria-expanded', String(on));
    if (!on) return;
    if (!newsOpen.size) { const f = newsAll()[0]; if (f) newsOpen.add(f.version); }
    pop.style.left = Math.round(document.querySelector('.rail').getBoundingClientRect().right + 8) + 'px';
    newsOpen.forEach(markRead); renderNews(); pop.focus();
  }
  // Versión nueva: abre Novedades una vez por versión, con el botón «Actualizar» arriba. Si Vigia está en la
  // bandeja, espera a que la abras. No baja nada hasta que pulses Actualizar.
  let upPending = null;
  function announceUpdate(v, quiet) {
    let seen = null; try { seen = localStorage.getItem('vigia-upd-shown'); } catch { /* sin almacenamiento */ }
    if (!v || seen === v) return;
    if (quiet) {   // ya la está viendo en Configuración: cuenta como avisada y no se abre luego sola
      upPending = null;
      try { localStorage.setItem('vigia-upd-shown', v); } catch { /* sin almacenamiento */ }
      return;
    }
    if (document.visibilityState !== 'visible') { upPending = v; return; }
    upPending = null;
    try { localStorage.setItem('vigia-upd-shown', v); } catch { /* sin almacenamiento */ }
    setNewsOpen(true);
  }
  document.addEventListener('visibilitychange', () => { if (upPending) setTimeout(() => announceUpdate(upPending), 800); });
  $('news-btn').addEventListener('click', (e) => { e.stopPropagation(); setNewsOpen($('news-pop').hidden); });
  $('news-close').addEventListener('click', () => setNewsOpen(false));
  $('news-list').addEventListener('click', (e) => {
    const row = e.target.closest('.news-row'); if (!row) return;
    const v = row.dataset.v;
    if (newsOpen.has(v)) newsOpen.delete(v); else newsOpen.add(v);
    markRead(v); renderNews();
  });
  $('news-upd-btn').addEventListener('click', runUpdate);
  document.addEventListener('mousedown', (e) => { const pop = $('news-pop'); if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#news-btn')) setNewsOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('news-pop').hidden) setNewsOpen(false); });
  fetch('changelog.json').then((r) => r.json()).then((l) => { newsList = Array.isArray(l) ? l : []; renderNews(); }).catch(() => { /* sin historial */ });
  send({ cmd: 'version' });

  // ---------- configuración: idioma y búsqueda automática ----------
  const I = window.vigiaI18n;
  Object.entries(I.langs).forEach(([code, name]) => { const o = el('option', null, name); o.value = code; o.translate = false; $('st-lang').append(o); });
  function applyLang(pref) {
    try { localStorage.setItem('vigia-lang', pref); } catch { /* sin almacenamiento */ }
    I.set(pref);
  }
  try { $('st-lang').value = localStorage.getItem('vigia-lang') || 'auto'; } catch { /* nada */ }
  $('st-lang').addEventListener('change', () => {
    applyLang($('st-lang').value);
    if (cfg) { cfg.lang = $('st-lang').value; send({ cmd: 'settingsSet', cfg }); }
  });
  $('st-boot').addEventListener('change', () => { $('st-boot').disabled = true; $('st-boot-msg').textContent = ''; send({ cmd: 'autoStartSet', on: $('st-boot').checked }); });
  function bootDone(d) {
    const b = $('st-boot'); b.disabled = false; b.checked = d.on;
    const m = $('st-boot-msg'); m.classList.toggle('bad', !d.ok);
    m.textContent = !d.ok ? `No se pudo: ${d.message}` : d.on ? 'Listo: la próxima vez que entres a Windows, Vigia se queda en la bandeja.' : 'Listo: Vigia ya no se abre sola.';
  }
  $('st-auto').addEventListener('change', () => { if (cfg) { cfg.updateCheck = $('st-auto').checked; send({ cmd: 'settingsSet', cfg }); } });
  // Datos de uso: el interruptor manda, y «Ver» enseña lo que saldría del PC tal cual
  $('st-tel').addEventListener('change', () => {
    if (!cfg) return;
    cfg.reportes = $('st-tel').checked;
    send({ cmd: 'settingsSet', cfg });
    $('st-tel-msg').textContent = cfg.reportes ? '' : window.vigiaI18n.t('Apagado. Se borró lo que estaba guardado.');
    $('st-tel-msg').classList.remove('bad');
    // lo que se vería ya no vale: se cierra el recuadro para no dejar a la vista algo viejo
    $('st-tel-json').hidden = true; $('st-tel-json').textContent = '';
    $('st-tel-show').textContent = window.vigiaI18n.t('Ver');
  });
  $('st-tel-show').addEventListener('click', () => {
    const box = $('st-tel-json');
    if (!box.hidden) { box.hidden = true; $('st-tel-show').textContent = window.vigiaI18n.t('Ver'); return; }
    send({ cmd: 'telVista' });
  });
  send({ cmd: 'settingsGet' });
  send({ cmd: 'uninstallInfo' });

  // ---------- ayuda y apoyo ----------
  const goView = (v) => document.querySelector(`.nav[data-view="${v}"]`)?.click();
  document.querySelectorAll('.hp-go').forEach((b) => b.addEventListener('click', () => goView(b.dataset.go)));
  const DOWNLOAD = 'https://vigiaos.vercel.app';
  $('sp-star').addEventListener('click', () => send({ cmd: 'openUrl', url: 'repo' }));
  $('sp-issue').addEventListener('click', () => send({ cmd: 'openUrl', url: 'https://github.com/JcperezDev/vigia/issues/new?title=Falla%3A%20' }));
  $('sp-idea').addEventListener('click', () => send({ cmd: 'openUrl', url: 'https://github.com/JcperezDev/vigia/issues/new?title=Idea%3A%20' }));
  $('sp-share').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(DOWNLOAD); $('sp-result').textContent = 'Enlace copiado.'; }
    catch { $('sp-result').textContent = `No pude copiar. El enlace es ${DOWNLOAD}`; }
  });
  function renderSupport(p) {
    const box = $('sp-links');
    box.replaceChildren();
    if (!p.links.length) {
      box.append(el('p', 'empty', p.error ? 'No pude cargar los enlaces para donar. Revisa la conexión y vuelve a abrir esta sección.' : 'Los enlaces para donar estarán aquí muy pronto.'));
      return;
    }
    p.links.forEach((l, i) => {
      const b = el('button', i === 0 ? 'btn primary sp-btn' : 'btn sp-btn', l.name);
      b.addEventListener('click', () => send({ cmd: 'openUrl', url: l.url }));
      box.append(b);
    });
    box.append(el('p', 'sp-safe', 'Se abre en el navegador. Vigia no ve el pago.'));
  }

  // ---------- recorrido ----------
  // La primera vez sale una bienvenida; el recorrido va por las secciones de verdad, una por paso.
  const TOUR = [
    { view: 'monitor', at: '.rail', title: 'Todo está en esta barra',
      text: 'Arriba, lo que miras. En «Mejorar», lo que cambia tu PC. En «Revisar», lo que solo lee. Nada cambia hasta que pulsas un botón.' },
    { view: 'monitor', at: '.chart-wrap', title: 'Monitor',
      text: 'Uso y temperatura de CPU, tarjeta gráfica y RAM. Si minimizas Vigia, deja de dibujar y casi no gasta.' },
    { view: 'sug', at: '#view-sug .head', title: 'Empieza por Sugerencias',
      text: 'Revisa la conexión, la pantalla, la memoria y los discos, y te dice qué mejorar y por qué. Por ejemplo: si tu Wi‑Fi pierde paquetes, te sugiere un cable. No cambia nada por su cuenta.' },
    { view: 'mem', at: '#view-mem .head', title: 'Memoria',
      text: '«Liberar ahora» devuelve RAM sin cerrar tus programas. Además se libera sola cuando el uso pasa del 60 %; ese número lo cambias más abajo, en «Automático».' },
    { view: 'tweaks', at: '#view-tweaks .head', title: 'Ajustes de Windows',
      text: 'Cada ajuste dice qué hace en palabras simples. Marca los que quieras y pulsa Aplicar. Los que tienen riesgo vienen apagados y avisados.' },
    { view: 'startup', at: '#view-startup .head', title: 'Apps e Inicio de Windows',
      text: 'En Apps de Windows quitas lo que viene de fábrica y no usas. Aquí apagas lo que arranca solo al encender el PC, sin borrarlo.' },
    { view: 'backups', at: '#bk-original', title: 'Todo tiene vuelta atrás',
      text: 'Antes de cada cambio, Vigia guarda cómo estaba. «Volver a como estaba» deja tu PC como antes de instalar Vigia.' },
    { view: 'games', at: '#ds-box', title: 'Resolución',
      text: 'Estira la pantalla para jugar. Si se ve mal y no confirmas, vuelve sola en 15 segundos.' },
    { view: 'help', at: '.rail-end', title: 'Atajos junto al reloj',
      text: 'Si cierras la ventana, Vigia se queda junto al reloj, en «Mostrar iconos ocultos». Con clic derecho optimizas, liberas memoria o cambias la resolución sin abrirla. Este recorrido está siempre en Ayuda.' },
  ];
  const WELCOME = { title: 'Bienvenido a Vigia',
    text: 'Vigia mide tu PC, te dice qué mejorar y hace los cambios contigo, siempre con copia para volver atrás. El recorrido dura un minuto.' };
  let tourAt = -1, tourFrom = null;
  const tourRO = new ResizeObserver(() => { if (tourAt >= 0 && !$('tour').hidden) tourPlace(); });   // las secciones cargan sus datos después
  const tourSeen = () => { try { return localStorage.getItem('vigia-tour') === 'done'; } catch { return true; } };
  const tourMark = () => { try { localStorage.setItem('vigia-tour', 'done'); } catch { /* sin almacenamiento */ } };

  function tourPlace() {
    const hole = $('tour-hole'), card = $('tour-card');
    const step = TOUR[tourAt];
    const t = step && document.querySelector(step.at);
    if (!t) { hole.hidden = true; card.classList.add('is-center'); card.style.left = card.style.top = ''; return; }
    const vw = innerWidth, vh = innerHeight, pad = 6;
    const r0 = t.getBoundingClientRect();
    const r = { left: Math.max(r0.left - pad, 8), top: Math.max(r0.top - pad, 8), right: Math.min(r0.right + pad, vw - 8), bottom: Math.min(r0.bottom + pad, vh - 8) };
    hole.hidden = false;
    Object.assign(hole.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` });
    card.classList.remove('is-center');
    const cw = card.offsetWidth, ch = card.offsetHeight, gap = 20;
    let x, y;
    if (r.right + gap + cw <= vw - 12) { x = r.right + gap; y = r.top; }
    else if (r.bottom + gap + ch <= vh - 12) { x = r.left; y = r.bottom + gap; }
    else if (r.left - gap - cw >= 12) { x = r.left - gap - cw; y = r.top; }
    else { x = r.left + 24; y = r.top + 24; }   // el destino ocupa casi toda la ventana: la tarjeta va encima
    card.style.left = `${Math.min(Math.max(x, 12), vw - cw - 12)}px`;
    card.style.top = `${Math.min(Math.max(y, 12), vh - ch - 12)}px`;
  }

  function tourShow(i) {
    tourAt = i;
    const welcome = i < 0, last = i === TOUR.length - 1;
    const step = welcome ? WELCOME : TOUR[i];
    if (!welcome) goView(step.view);
    $('tour').hidden = false;
    $('tour-title').textContent = step.title;
    $('tour-text').textContent = step.text;
    $('tour-count').textContent = welcome ? '' : `${i + 1} de ${TOUR.length}`;
    $('tour-prev').hidden = welcome || i === 0;
    $('tour-skip').textContent = welcome ? 'Lo exploro solo' : 'Saltar';
    $('tour-skip').style.visibility = last ? 'hidden' : '';
    $('tour-next').textContent = welcome ? 'Ver el recorrido' : last ? 'Terminar' : 'Siguiente';
    if (welcome) { $('tour-hole').hidden = true; $('tour-card').classList.add('is-center'); $('tour-card').style.left = $('tour-card').style.top = ''; }
    tourRO.disconnect();
    if (welcome) { /* tarjeta centrada */ }
    else { const t = document.querySelector(step.at); t?.scrollIntoView({ block: 'nearest' }); if (t) tourRO.observe(t); requestAnimationFrame(tourPlace); }
    $('tour-next').focus();
  }
  function tourEnd() {
    tourMark();
    $('tour').hidden = true; tourAt = -1; tourRO.disconnect();
    if (tourFrom) { goView(tourFrom); tourFrom = null; }
  }
  function tourStart(welcome) {
    tourFrom = document.querySelector('.nav.is-active')?.dataset.view || 'monitor';
    tourShow(welcome ? -1 : 0);
  }
  $('tour-next').addEventListener('click', () => (tourAt === TOUR.length - 1 ? (tourFrom = null, tourEnd()) : tourShow(tourAt + 1)));
  $('tour-prev').addEventListener('click', () => tourShow(Math.max(tourAt - 1, 0)));
  $('tour-skip').addEventListener('click', tourEnd);
  $('hp-tour').addEventListener('click', () => tourStart(false));
  document.addEventListener('keydown', (e) => {
    if ($('tour').hidden) return;
    if (e.key === 'Escape') tourEnd();
    else if (e.key === 'ArrowRight' && tourAt >= 0) $('tour-next').click();
    else if (e.key === 'ArrowLeft' && tourAt > 0) $('tour-prev').click();
    else if (e.key === 'Tab') {   // el foco no sale de la tarjeta
      const f = [...$('tour-card').querySelectorAll('button')].filter((b) => !b.hidden);
      const k = f.indexOf(document.activeElement);
      if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  addEventListener('resize', () => { const t = $('tour'); if (t && !t.hidden && tourAt >= 0) tourPlace(); });
  window.addEventListener('vigia-lang', () => { const t = $('tour'); if (t && !t.hidden && tourAt >= 0) requestAnimationFrame(tourPlace); });
  // la bienvenida espera a que termine la animación de entrada
  const tourLater = () => { if (!window.__vigiaSnap) firstRun(); };

  // ---------- primera vez: licencia y protecciones ----------
  // Sale una vez (y otra si cambia la licencia). Hasta aceptar no se sigue; las protecciones las comprueba el backend.
  let protZones = [], protDefault = [], protBattery = false, termsVersion = null, firstRunWaiting = false;
  const protNow = () => (cfg && Array.isArray(cfg.protect) ? cfg.protect : protDefault);
  function renderProt(box, on, change) {
    if (!box) return;
    // «Batería y suspensión» es de portátiles: en un sobremesa solo sale si ya estaba marcada (para poder quitarla)
    box.replaceChildren(...protZones.filter((z) => z.id !== 'update' && (z.id !== 'laptop' || protBattery || on.includes(z.id))).map((z) => {
      const l = el('label', 'chk'), i = el('input'), t = el('span');
      i.type = 'checkbox'; i.value = z.id; i.checked = on.includes(z.id);
      t.append(el('b', null, z.title), el('span', null, z.detail));
      if (change) i.addEventListener('change', () => change([...box.querySelectorAll('input:checked')].map((x) => x.value)));
      l.append(i, t); return l;
    }));
  }
  function firstRun() {
    if (!cfg || !termsVersion) { firstRunWaiting = true; return; }
    if (cfg.terms === termsVersion) { if (!tourSeen()) tourStart(true); return; }
    renderProt($('terms-prot'), protNow());
    $('terms-ok').checked = false; $('terms-go').disabled = true;
    $('terms').hidden = false; $('terms').querySelector('.tour-card').focus();
  }
  $('terms-ok').addEventListener('change', () => { $('terms-go').disabled = !$('terms-ok').checked; });
  $('terms-lic').addEventListener('click', () => send({ cmd: 'openUrl', url: 'https://github.com/JcperezDev/vigia/blob/main/LICENSE' }));
  $('terms-go').addEventListener('click', () => {
    if (!$('terms-ok').checked || !cfg) return;
    cfg.terms = termsVersion;
    cfg.protect = [...$('terms-prot').querySelectorAll('input:checked')].map((x) => x.value);
    send({ cmd: 'settingsSet', cfg });
    $('terms').hidden = true;
    if (!tourSeen()) tourStart(true);
  });
  setTimeout(() => { if (window.vigiaIntroActive && vigiaIntroActive()) addEventListener('vigia-intro-end', () => setTimeout(tourLater, 300), { once: true }); else tourLater(); }, 900);


  // ---------- «Analizando…»: la sección se tapa con el cubo de Vigia y un haz que lo recorre ----------
  // Sale al pulsar Analizar (no al abrir una sección: esa lectura va en silencio) y después de aplicar un cambio, mientras
  // se vuelve a leer el PC para enseñar que quedó. Se quita cuando llega la respuesta de esa sección; dura al menos 1,1 s
  // para que se vea qué pasó, y nunca más de 3 min (si algo no responde, la sección no se queda tapada).
  const SCAN_END = { cleanScan: 'storage', optStatus: 'storage', healthScan: 'health', hw: 'hw', bios: 'bios', usbList: 'iso', apps: 'apps',
    startup: 'startup', games: 'games', backups: 'backups', suggest: 'sug', diagRun: 'diag', netInfo: 'net', tweaks: 'tweaks', tools: 'tools', sec: 'diag', secPos: 'diag', bloat: 'apps', drivers: 'drivers' };
  // Sugerencias no va aquí: tiene su propia animación (anillo y lista de lo que revisa) y la genérica la tapaba.
  const SCAN_MIN = 1100, SCAN_MAX = 180000;
  const scans = new Map();
  let scanSeq = 0;
  const HEX = 'M12 3 20 7.5V16.5L12 21 4 16.5V7.5Z';
  // Chip con patillas que se encienden en ola, pistas por las que corren datos hacia el chip y un barrido por encima.
  function biosChipSvg(still = false) {
    const pins = [];
    for (let i = 0; i < 6; i++) {
      const p = 31 + i * 7.6, d = (i * 0.12).toFixed(2);
      pins.push(`<rect class="bc-pin" x="${p}" y="18" width="3.4" height="8" style="animation-delay:${d}s"/>`,
        `<rect class="bc-pin" x="${p}" y="74" width="3.4" height="8" style="animation-delay:${(0.72 + i * 0.12).toFixed(2)}s"/>`,
        `<rect class="bc-pin" x="18" y="${p}" width="8" height="3.4" style="animation-delay:${(1.44 + i * 0.12).toFixed(2)}s"/>`,
        `<rect class="bc-pin" x="74" y="${p}" width="8" height="3.4" style="animation-delay:${(2.16 + i * 0.12).toFixed(2)}s"/>`);
    }
    const traces = ['M50 18V4', 'M50 82V96', 'M18 50H4', 'M82 50H96', 'M35 18V10H20', 'M65 82V90H80', 'M18 65H10V80', 'M82 35H90V20']
      .map((d, i) => `<path class="bc-trace" d="${d}" style="animation-delay:${(i * 0.18).toFixed(2)}s"/>`).join('')
      + [[50, 4], [50, 96], [4, 50], [96, 50], [20, 10], [80, 90], [10, 80], [90, 20]]
        .map(([x, y], i) => `<circle class="bc-via" cx="${x}" cy="${y}" r="2.2" style="animation-delay:${(i * 0.18).toFixed(2)}s"/>`).join('');
    if (still) return `<svg class="bc bc-still" viewBox="0 0 100 100" aria-hidden="true"><circle class="bc-halo" cx="50" cy="50" r="46"/>${traces}${pins.join('')}`
      + '<rect class="bc-body" x="26" y="26" width="48" height="48" rx="5"/><rect class="bc-core" x="36" y="36" width="28" height="28" rx="2.5"/>'
      + '<text class="bc-txt" x="50" y="54.2" text-anchor="middle">BIOS</text></svg>';
    return `<svg class="scan-ico bc" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="bc-clip"><rect x="26" y="26" width="48" height="48" rx="5"/></clipPath></defs>`
      + `<circle class="bc-halo" cx="50" cy="50" r="46"/>${traces}${pins.join('')}`
      + '<rect class="bc-body" x="26" y="26" width="48" height="48" rx="5"/><rect class="bc-core" x="36" y="36" width="28" height="28" rx="2.5"/>'
      + '<text class="bc-txt" x="50" y="54.2" text-anchor="middle">BIOS</text>'
      + '<g clip-path="url(#bc-clip)"><rect class="bc-beam" x="26" y="20" width="48" height="5"/></g></svg>';
  }
  // Drivers: una gráfica de lado (dos ventiladores girando, conector PCIe con contactos dorados en ola) y, encima, el
  // paquete del driver del que bajan datos por una pista hasta la tarjeta. Sin números: que no parezca un dato real.
  function drvCardSvg() {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // giro con SMIL alrededor del centro exacto de cada ventilador (con CSS el centro se iba fuera al escalar el SVG)
    const spin = (cx, cy, dur) => (still ? '' : `<animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="${dur}s" repeatCount="indefinite"/>`);
    const fan = (cx, cy, dur) => `<circle class="dc-fan-ring" cx="${cx}" cy="${cy}" r="14.5"/><g class="dc-fan">`
      + [0, 60, 120, 180, 240, 300].map((a) => `<path class="dc-blade" d="M${cx} ${cy - 3}C${cx + 3} ${cy - 9} ${cx + 9} ${cy - 12} ${cx + 11} ${cy - 9}C${cx + 8} ${cy - 6} ${cx + 4} ${cy - 3} ${cx} ${cy - 3}Z" transform="rotate(${a} ${cx} ${cy})"/>`).join('')
      + spin(cx, cy, dur) + `</g><circle class="dc-hub" cx="${cx}" cy="${cy}" r="3.4"/>`;
    // contactos dorados a lo largo de la tarjeta, con la muesca del PCIe tras los primeros
    const pins = Array.from({ length: 18 }, (_, i) => `<rect class="dc-pin" x="${24 + i * 4.4 + (i > 3 ? 4 : 0)}" y="82" width="2.8" height="8" rx=".6" style="animation-delay:${(i * 0.07).toFixed(2)}s"/>`).join('');
    const packets = [0, 0.45, 0.9].map((d) => `<rect class="dc-pkt" x="56.5" y="22" width="7" height="5" rx="1.4" style="animation-delay:${d}s"/>`).join('');
    return '<svg class="scan-ico dc" viewBox="0 0 120 100" aria-hidden="true">'
      // el paquete: una caja con su cinta y una flecha que baja
      + '<g transform="translate(2.5 0)"><g class="dc-box"><path class="dc-box-b" d="M48 6 60 1 72 6V18L60 23 48 18Z"/><path class="dc-box-l" d="M48 6 60 11 72 6M60 11V23"/>'
      + '<path class="dc-arrow" d="M60 13.5V19.5M57.4 17 60 19.6 62.6 17"/></g>'
      + '<path class="dc-trace" d="M60 24V46"/>' + packets + '</g>'
      + '<rect class="dc-bracket" x="7" y="43" width="6" height="42" rx="1.2"/><rect class="dc-slot" x="8.7" y="50" width="2.6" height="11" rx="1"/><rect class="dc-slot" x="8.7" y="65" width="2.6" height="11" rx="1"/>'
      + '<rect class="dc-pcb" x="13" y="46" width="101" height="36" rx="4.5"/>'
      + fan(43, 64, 0.8) + fan(82, 64, 0.72)
      + '<rect class="dc-led" x="100" y="51" width="9" height="2.6" rx="1.3"/>'
      + pins + '</svg>';
  }
  // Red: un medidor de velocidad con la aguja moviéndose; el avance va solo en la barra de abajo (una sola señal de carga)
  function netGaugeSvg() {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ticks = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 - i / 8), c = Math.cos(a), sn = Math.sin(a);
      return `<line class="ng-tick" x1="${(60 + c * 38).toFixed(1)}" y1="${(66 - sn * 38).toFixed(1)}" x2="${(60 + c * 33).toFixed(1)}" y2="${(66 - sn * 33).toFixed(1)}"/>`; }).join('');
    const swing = still ? '' : '<animateTransform attributeName="transform" type="rotate" values="-72 60 66;38 60 66;12 60 66;64 60 66;-72 60 66" keyTimes="0;.35;.55;.8;1" dur="3.4s" repeatCount="indefinite" calcMode="spline" keySplines=".4 0 .2 1;.4 0 .2 1;.4 0 .2 1;.4 0 .2 1"/>';
    return '<svg class="scan-ico ng" viewBox="0 0 120 72" aria-hidden="true">'
      + '<path class="ng-track" d="M16 66A44 44 0 0 1 104 66"/><path class="ng-fill" pathLength="100" d="M16 66A44 44 0 0 1 104 66"/>' + ticks
      + `<g class="ng-needle"><path d="M58.6 66 60 30 61.4 66Z"/>${swing}</g><circle class="ng-hub" cx="60" cy="66" r="4.2"/></svg>`;
  }
  function scanStart(view, label, kind) {
    const v = $(`view-${view}`), main = document.querySelector('main');
    if (!v || !main) return;
    const had = scans.get(view);
    if (had && had.kind === kind) { had.label.textContent = label; return; }
    if (had) { scanStop(view); }   // otra animación (p. ej. «Comprobando que se aplicó…»): se cambia por la de esta tarea
    const id = `scan-clip-${++scanSeq}`;
    const layer = el('div', 'scan');
    layer.setAttribute('role', 'status'); layer.setAttribute('aria-live', 'polite');
    layer.innerHTML = kind === 'bios' ? biosChipSvg() : kind === 'net' ? netGaugeSvg() : `<svg class="scan-ico" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><path d="${HEX}"/></clipPath></defs>`
      + '<circle class="scan-ring" cx="12" cy="12" r="11.3" pathLength="100"/>'
      + `<path class="scan-hex" d="${HEX}M4 7.5 12 12 20 7.5M12 12V21"/>`
      + `<g clip-path="url(#${id})"><rect class="scan-glow" x="3" y="-6" width="18" height="6"/><rect class="scan-beam" x="3" y="-0.6" width="18" height="0.6"/></g></svg>`;
    if (kind === 'bios') layer.classList.add('scan-bios');
    if (kind === 'net') layer.classList.add('scan-net');
    const lab = el('strong', null, label);
    const bar = el('i', 'scan-bar'); bar.append(el('b'));
    layer.append(lab);
    layer.append(bar);   // el título de la sección queda a la vista; no se repite debajo
    const place = () => {
      const r = main.getBoundingClientRect(), h = v.querySelector('.head');
      const top = h ? Math.max(r.top, Math.min(r.bottom - 160, h.getBoundingClientRect().bottom + 6)) : r.top;
      Object.assign(layer.style, { left: `${r.left}px`, top: `${top}px`, width: `${r.width}px`, height: `${r.bottom - top}px` });
    };
    place(); v.append(layer); v.classList.add('is-scanning'); v.setAttribute('aria-busy', 'true');
    addEventListener('resize', place);
    const t = { t0: performance.now(), kind, layer, label: lab, place, max: setTimeout(() => scanStop(view), SCAN_MAX) };
    scans.set(view, t);
  }
  function scanStop(view) {
    const t = scans.get(view); if (!t) return;
    scans.delete(view); clearTimeout(t.max); clearTimeout(t.fallback); removeEventListener('resize', t.place);
    const v = $(`view-${view}`); v.classList.remove('is-scanning'); v.removeAttribute('aria-busy');
    t.layer.classList.add('out'); setTimeout(() => t.layer.remove(), 200);
  }
  function scanEnd(view) {
    const t = scans.get(view); if (!t || t.ending) return;
    t.ending = true;
    setTimeout(() => { if (scans.get(view) === t) scanStop(view); }, Math.max(0, SCAN_MIN - (performance.now() - t.t0)));   // si ya la sustituyó otra, no se la lleva
  }
  const SCAN_BTN = { scan: 'storage', 'o-analyze': 'storage', 'h-scan': 'health', 'hw-reload': 'hw', 'bi-reload': 'bios', 'usb-refresh': 'iso',
    'ap-scan': 'apps', 'su-reload': 'startup', 'gm-reload': 'games', 'bk-reload': 'backups', 'd-run': 'diag' };
  for (const [id, view] of Object.entries(SCAN_BTN)) {
    const b = $(id);
    // solo un clic de verdad y solo si el botón aceptó (se puso «ocupado»); las lecturas al abrir la sección van sin animación
    if (b) b.addEventListener('click', (e) => { if (e.isTrusted && b.classList.contains('busy')) scanStart(view, 'Analizando…'); });
  }

  // ---------- después de aplicar: volver a leer la sección para que se vea lo que quedó ----------
  // Solo si salió bien (aunque sea en parte: lo que se aplicó tiene que verse). Muchas operaciones ya mandan su lectura
  // nueva detrás del «terminado»; si a los 1,5 s no llegó, se pide aquí.
  const REREAD_NOW = {
    net: () => send({ cmd: 'netRead' }), tweaks: () => send({ cmd: 'tweaksList' }), startup: () => send({ cmd: 'startupList' }),
    backups: () => send({ cmd: 'backupsList' }), games: () => send({ cmd: 'gamesGet' }), tools: () => send({ cmd: 'toolsList' }),
    diag: () => { send({ cmd: 'diagRun' }); send({ cmd: 'secGet' }); }, sug: () => send({ cmd: 'suggest' }),
    apps: () => send({ cmd: 'appsScan', force: true }), storage: () => send({ cmd: 'optStatus', analyze: false }),
  };
  const NO_REREAD = new Set(['autoStart', 'wallDone', 'ptrDone', 'memFreed', 'simpleDone']);   // ya enseñan su resultado en su sitio
  function appliedOk(p) {
    if (Array.isArray(p)) return p.some((r) => r && r.ok);
    if (p && Array.isArray(p.results)) return p.results.some((r) => r.ok);
    if (p && typeof p.ok === 'boolean') return p.ok;
    if (p && typeof p.removed === 'number') return p.removed > 0;
    return true;
  }
  function afterApply(type, p) {
    if (NO_REREAD.has(type) || !appliedOk(p) || (p && p.pending)) return;
    const cur = document.querySelector('main > .view:not([hidden])');
    const view = cur && cur.id.slice(5);
    if (!REREAD_NOW[view]) return;
    if (type === 'appsDone' && apBusy) return;
    loaded.set(view, changes);
    scanStart(view, 'Comprobando que se aplicó…');
    const t = scans.get(view);
    if (t) t.fallback = setTimeout(() => { if (scans.get(view) === t && !t.ending) REREAD_NOW[view](); }, 1500);
  }
  // ---------- mensajes del backend ----------
  // respuestas que significan que algo del sistema cambió
  const DONE = new Set(['netDone', 'tweaksDone', 'simpleDone', 'bloatDone', 'appsDone', 'appsRestored', 'startupAll', 'secDone', 'sugDone', 'gameDone', 'backupDone', 'optDone', 'autoStart', 'wallDone', 'memFreed', 'startupDone', 'displayDone', 'toolDone', 'ptrDone']);
  if (host) host.addEventListener('message', (e) => {
    const { type, payload } = e.data;
    if (DONE.has(type)) changed();
    if (SCAN_END[type] && !(SCAN_END[type] === 'net' && netAll)) scanEnd(SCAN_END[type]);   // midiendo la red: la animación sigue hasta la velocidad
    if (type === 'error') { [...scans.keys()].forEach(scanStop); drvError(); if (netAll) { netAll = false; renderNetRun(); } }
    if (type === 'telemetry') { if (window.vigiaIntroData) vigiaIntroData(payload); render(payload); }
    else if (type === 'healthScan') renderHealth(payload);
    else if (type === 'netInfo') { lastNetChecks = payload.checks || []; renderNetInfo(payload); }
    else if (type === 'netDnsBench') netDnsDone(payload);
    else if (type === 'netSpeedLive') { if (netAll) scanStart('net', payload.phase === 'up' ? 'Midiendo la subida…' : payload.phase === 'down' ? 'Midiendo la bajada…' : 'Midiendo la velocidad…', 'net'); }
    else if (type === 'netSpeed') netSpeedDone(payload);
    else if (type === 'netDone') { const m = $(netOp === 'dns' ? 'net-dns-msg' : 'net-fix-msg'); if (m) { m.textContent = payload.message; m.className = `sec-msg ${payload.ok ? 'ok' : 'bad'}`; } }
    else if (type === 'diagRun') renderDiag(payload);
    else if (type === 'sec') renderSec(payload);
    else if (type === 'secPos') renderSecPos(payload);
    else if (type === 'secProgress') { const m = $('sec-msg'); if (m) m.textContent = payload; }
    else if (type === 'secDone') { secBusy = false; const m = mitBusy && $('secpos-msg') ? $('secpos-msg') : $('sec-msg'); mitBusy = false; if (m) { m.textContent = payload.message; m.dataset.keep = '1'; m.className = `sec-msg ${payload.ok ? 'ok' : 'bad'}`; } }
    else if (type === 'suggest') renderSug(payload);
    else if (type === 'support') renderSupport(payload);
    else if (type === 'telVista') {
      const box = $('st-tel-json');
      box.textContent = payload.on ? payload.texto : window.vigiaI18n.t('Nada: los datos de uso están apagados.');
      box.hidden = false;
      $('st-tel-show').textContent = window.vigiaI18n.t('Ocultar');
      if (payload.on && payload.texto.trim() === '[]') box.textContent = window.vigiaI18n.t('Nada todavía: aún no hay nada que enviar.');
    }
    else if (type === 'optStatus') renderOpt(payload);
    else if (type === 'memStatus') renderMem(payload);
    else if (type === 'memFreed') renderFreed(payload);
    else if (type === 'settings') {
      cfg = payload.cfg;
      send({ cmd: 'wallGet' }); send({ cmd: 'ptrGet' });
      $('st-auto').checked = cfg.updateCheck;
      $('st-tel').checked = cfg.reportes !== false;
      protZones = payload.protectZones || []; protDefault = payload.protectDefault || []; protBattery = !!payload.hasBattery; termsVersion = payload.termsVersion;
      renderProt($('st-prot'), protNow(), (ids) => { cfg.protect = ids; send({ cmd: 'settingsSet', cfg }); });
      if (firstRunWaiting) { firstRunWaiting = false; firstRun(); }
      if (typeof payload.autoStart === 'boolean') $('st-boot').checked = payload.autoStart;
      if (cfg.lang && $('st-lang').value !== cfg.lang) { $('st-lang').value = cfg.lang; applyLang(cfg.lang); }
      $('m-auto').checked = cfg.memAuto; $('m-thr').value = cfg.memAutoThreshold; $('m-int').value = cfg.memAutoIntervalMin;
      $('m-timer').checked = cfg.timerRes !== false; renderTimer(payload.timer);
    }
    else if (type === 'tweaks') { renderTweaks(payload); apNote(payload.items); renderNetTw(); }
    else if (type === 'bios') renderBios(payload);
    else if (type === 'drivers') drvIn(payload);
    else if (type === 'drvProgress') drvProgress(payload);
    else if (type === 'drvRp') drvRp(payload);
    else if (type === 'hw') { hw = payload; busyBtn($('hw-reload'), false, 'Leer otra vez'); renderHw(); }
    else if (type === 'hwBench') {
      if (payload.running) hwBench = { running: true, error: null };
      else { hwBench = { running: false, error: payload.error || null }; if (hw && payload.history) hw.bench = payload.history; }
      renderHw();
    }
    else if (type === 'biosSetupDone') biosSetupDone(payload);
    else if (type === 'biosDone') { if (!payload.ok) releaseBusy($('view-bios')); $('bi-result').textContent = payload.message; $('bi-result').classList.toggle('bad', !payload.ok); }
    else if (type === 'isoSource') renderIsoSource(payload);
    else if (type === 'isoOutput') { isoOut = payload.path; $('iso-out').textContent = `Se guarda como ${isoOut}`; isoReady(); }
    else if (type === 'isoProgress') isoProgress(payload);
    else if (type === 'isoDone') isoDone(payload);
    else if (type === 'usbList') usbList(payload);
    else if (type === 'usbChanged') usbChanged();
    else if (type === 'usbIso') usbSetIso(payload.path, payload.bytes);
    else if (type === 'usbProgress') usbProgress(payload);
    else if (type === 'usbDone') usbDone(payload);
    else if (type === 'isoDl') isoDl(payload);
    else if (type === 'tweaksProgress') renderTweaksProgress(payload);
    else if (type === 'tweaksDone') { renderTweaksDone(payload); netTwDone(payload); if (!$('view-tweaks').hidden) send({ cmd: 'plansGet' }); }
    else if (type === 'bloat') { renderBloat(payload); }
    else if (type === 'wall') renderWall(payload);
    else if (type === 'ptr') renderPtr(payload);
    else if (type === 'ptrDone') { $('ptr-result').textContent = payload.message; $('ptr-result').classList.toggle('bad', !payload.ok); }
    else if (type === 'wallDone') { $('wall-result').textContent = payload.ok ? '' : payload.message; $('wall-result').classList.toggle('bad', !payload.ok); }
    else if (type === 'simplePlan') smPlan(payload);
    else if (type === 'simpleStep') smStep(payload);
    else if (type === 'simpleDone') smDone(payload);
    else if (type === 'rebootState') { smReboot(payload); sugRebootState(payload); biosRebootState(payload); }
    else if (type === 'procs') renderProcs(payload);
    else if (type === 'procDone') { $('pr-alert').hidden = false; $('pr-alert').textContent = payload.message; }
    else if (type === 'bloatDone') {
      const bad = payload.filter((r) => !r.ok);
      $('ap-result').textContent = bad.length ? `No se pudieron quitar: ${bad.map((r) => `${r.id} (${r.error})`).join('; ')}.` : `${plural(payload.length, 'app quitada', 'apps quitadas')}.`;
    }
    else if (type === 'apps') renderApps(payload);
    else if (type === 'appsPlan') renderAppsPlan(payload);
    else if (type === 'appsStep') apStep(payload);
    else if (type === 'appsDone') apDone(payload);
    else if (type === 'appsUninstalled') apUninstalled(payload);
    else if (type === 'appsLeftovers') apLeftShow(payload);
    else if (type === 'appsLeftDone') apLeftDone(payload);
    else if (type === 'appsLeftAuto') apLeftAuto(payload);
    else if (type === 'appsRestored') { $('ap-result').textContent = payload.message; $('ap-result').classList.toggle('bad', !payload.ok); }
    else if (type === 'appsExported') {
      busyBtn($('ap-export'), false, 'Exportar lista');
      $('ap-result').textContent = payload.ok ? `Lista guardada en ${payload.path}` : `No se pudo exportar: ${payload.path}`; $('ap-result').classList.toggle('bad', !payload.ok);
    }
    else if (type === 'tools') renderTools(payload);
    else if (type === 'startup') { renderStartup(payload); suAllShow(payload); }
    else if (type === 'startupAll') suAllDone(payload);
    else if (type === 'autoStart') bootDone(payload);
    else if (type === 'nv') { renderNv(payload); nvDirty(); }
    else if (type === 'nvDone') nvDone(payload);
    else if (type === 'plans') renderPlans(payload);
    else if (type === 'planDone') { ppMsg = { id: ppBusy, ok: payload.ok, text: payload.message }; ppBusy = null; }
    else if (type === 'games') { busyBtn($('gm-reload'), false, 'Analizar'); renderRig(payload.rig); renderLibrary(payload.library); renderFps(payload.fps); }
    else if (type === 'sugDone') sugDone_(payload);
    else if (type === 'gameDone' && payload.lib) { const m = $('gl-msg'); m.textContent = payload.message; m.className = `result ${payload.ok ? 'ok' : 'bad'}`; if (payload.refresh) send({ cmd: 'gamesGet' }); }
    else if (type === 'gameDone') $('gm-result').textContent = payload.message;
    else if (type === 'fpsState') renderFpsState(payload);
    else if (type === 'latState') sugLatState(payload);
    else if (type === 'backups') renderBackups(payload);
    else if (type === 'backupDone') {
      $('bk-result').textContent = payload.message + (payload.errors.length ? ` ${payload.errors.join('; ')}` : '');
      $('bk-result').classList.toggle('bad', !payload.ok);
      if (payload.id === wallBk) {
        busyBtn($('wall-back'), false, 'Volver al fondo de antes');
        $('wall-result').textContent = payload.ok ? '' : payload.message + (payload.errors.length ? ` ${payload.errors.join('; ')}` : '');
        $('wall-result').classList.toggle('bad', !payload.ok);
      }
      if (payload.id && payload.id === apLeftBk) {
        busyBtn($('ap-left-undo'), false, 'Volver a poner el registro');
        $('ap-left-result').textContent = payload.ok ? 'Registro de antes puesto. Las carpetas se recuperan desde la Papelera.' : payload.message + (payload.errors.length ? ` ${payload.errors.join('; ')}` : '');
        $('ap-left-result').classList.toggle('bad', !payload.ok);
        if (payload.ok) $('ap-left-undo').hidden = true;
      }
      if (payload.id === ptrBk) {
        $('ptr-result').textContent = payload.ok ? 'Puntero de antes puesto.' : payload.message + (payload.errors.length ? ` ${payload.errors.join('; ')}` : '');
        $('ptr-result').classList.toggle('bad', !payload.ok);
      }
      send({ cmd: 'wallGet' }); send({ cmd: 'ptrGet' });
    }
    else if (type === 'startupDone') {
      $('su-result').textContent = payload.ok ? '' : `No se pudo cambiar: ${payload.message}`;
      $('su-result').classList.toggle('bad', !payload.ok);
    }
    else if (type === 'display') { busyBtn($('ds-apply'), false); renderDisplay(payload); }
    else if (type === 'displayDone') {
      // al estirar se enseña lo que hizo aparte del cambio (resolución creada en la gráfica, Fortnite)
      const extraMsg = payload.ok && payload.pending ? payload.message.replace(/^Pantalla en [^.]+\. ?/, '') : payload.message;
      $('ds-result').textContent = extraMsg;
      $('ds-result').classList.toggle('bad', !payload.ok);
      dsConfirm(payload.ok && payload.pending);
    }
    else if (type === 'supportReport') {
      const tr = (s) => window.vigiaI18n.t(s);
      busyBtn($('st-report'), false, 'Copiar reporte');
      navigator.clipboard.writeText(payload.text || '')
        .then(() => { $('st-report-msg').textContent = tr('Reporte copiado. Pégalo en el chat de soporte.'); $('st-report-msg').classList.remove('bad'); })
        .catch(() => { $('st-report-msg').textContent = tr('No se pudo copiar el reporte.'); $('st-report-msg').classList.add('bad'); });
      $('st-report').blur();
    }
    else if (type === 'canal') {
      // Vigia Dev: se nota en la barra y en el título, para no confundirla con la instalada
      document.body.classList.toggle('is-dev', !!payload.dev);
      if (payload.dev && !document.querySelector('.brand .dev-tag')) {
        const t = document.createElement('span'); t.className = 'dev-tag'; t.textContent = 'Dev';
        document.querySelector('.brand')?.appendChild(t);
        document.title = payload.nombre || 'Vigia Dev';
      }
    }
    else if (type === 'update') renderUpdate(payload);
    else if (type === 'uninstallInfo') { unInfo = payload || {}; $('st-un').hidden = !unInfo.can; $('st-un-sub').textContent = unInfo.purge ? 'Quita la app, su carpeta y sus datos.' : 'Quita la app y su carpeta.'; }
    else if (type === 'uninstallDone') { busyBtn($('st-un-go'), false, 'Desinstalar'); const m = $('st-un-msg'); m.textContent = payload?.message || ''; m.classList.toggle('bad', !payload?.ok); }
    else if (type === 'toolDone') {
      const b = document.querySelector(`[data-tool="${CSS.escape(payload.id)}"]`);
      if (payload.id === 'restorepoint' && b) busyBtn(b, false, 'Ejecutar');
      $('tl-result').textContent = payload.ok ? (payload.message || '') : `No se pudo abrir: ${payload.message}`;
      $('tl-result').classList.toggle('bad', !payload.ok);
    }
    else if (type === 'optProgress') {
      $('op-line').textContent = payload.line;
      if (payload.pct != null) { $('op-bar').parentElement.classList.remove('indet'); $('op-bar').style.width = `${payload.pct}%`; }
    } else if (type === 'optDone') {
      optBusy = false; $('oprun').hidden = true;
      $('o-analyze').disabled = false;
      $('op-result').textContent = payload.ok ? `${payload.letter} optimizada en ${fmt(payload.seconds, 0)} s.`
        : payload.cancelled ? `Detuviste ${payload.letter}. No pasa nada: el disco queda bien.`
        : `No se pudo optimizar ${payload.letter}. ${payload.summary}`;
      $('op-result').classList.toggle('bad', !payload.ok && !payload.cancelled);
    }
    else if (type === 'cleanScan') {
      $('scan').classList.remove('busy'); $('scan').textContent = 'Analizar';
      targets = payload; renderTargets();
      // una frase por nodo: así cada una se traduce sola
      if (lastRun) { $('clean-total').replaceChildren(...lastRun.flatMap((x, k) => (k ? [' ', el('span', null, x)] : [el('span', null, x)]))); lastRun = null; }
    } else if (type === 'cleanRun') {
      $('run').textContent = 'Limpiar seleccionado';
      const extra = payload.skipped ? `; ${payload.skipped} en uso se saltaron` : '';
      lastRun = [`Liberados ${gb(payload.freedBytes)} (${payload.deleted} archivos${extra}).`];
      // lo de Descargas no está liberado todavía: está en la Papelera
      if (payload.recycled) {
        const moved = `De Descargas, ${payload.recycled} a la Papelera (${gb(payload.recycledBytes)}): ese espacio se libera cuando la vacíes.`;
        if (!payload.freedBytes && !payload.deleted) lastRun = payload.skipped ? [moved, `${payload.skipped} se saltaron.`] : [moved];
        else lastRun.push(moved);
      }
      // la animación de «Limpiando archivos…» sigue sin cortarse mientras se vuelve a medir; la quita la lectura nueva
      scanStart('storage', 'Comprobando que se aplicó…');
      send({ cmd: 'cleanScan' });
    } else if (type === 'pawnAsk') {
      // si ya dijo «Ahora no», no se vuelve a mostrar solo
      $('pawn-ask').hidden = !!payload.declined;
    } else if (type === 'pawnState') {
      const m = $('pawn-msg');
      if (payload.waiting) m.textContent = 'Se instalará cuando cierres el juego.';
      else if (payload.ok) { $('pawn-ask').hidden = true; }
      else { m.textContent = payload.error || 'No se pudo instalar PawnIO.'; $('pawn-yes').disabled = false; }
    } else if (type === 'error') {
      releaseBusy(); secBusy = mitBusy = false;
      $('notes').hidden = false; $('notes').textContent = `Error: ${payload}`;
    }
    if (DONE.has(type)) afterApply(type, payload);
  });

  resize();
})();
