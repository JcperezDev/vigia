// Animación al abrir Vigia (~2,3 s): el cubo del logo se dibuja, lee el PC de verdad (procesador, gráfica y memoria
// con sus nombres reales, del primer dato del Monitor), la tapa cae y lo cierra, y el cubo vuela a su sitio en la barra
// mientras la app se abre detrás en forma de hexágono. Un clic o una tecla la salta. Solo cuando la pide Vigia
// (window.__vigiaIntro, al abrir la ventana; no se puede apagar) y nunca con «reducir movimiento».
(() => {
  'use strict';
  const root = document.documentElement;
  const reduce = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const want = () => window.__vigiaIntro === true && !window.__vigiaSnap && !reduce();

  let data = null;        // primer dato del Monitor
  let onData = null;      // si llega a mitad de la animación
  let state = 'idle';     // idle → run → done
  window.vigiaIntroData = (s) => { if (!data && s && s.cpu) { data = s; if (onData) onData(); } };
  window.vigiaIntroActive = () => state === 'run' || root.classList.contains('intro-on');

  // Antes de pintar nada: la app se queda tapada (clip) hasta que el hexágono la abra.
  if (want()) root.classList.add('intro-on');

  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn());
  window.vigiaIntroPlay = () => { if (state === 'run' || reduce()) return; root.classList.add('intro-on'); ready(run); };
  if (root.classList.contains('intro-on')) ready(run);

  // ---------- geometría (unidades del escenario 860 × 440; el cubo es el del logo a 10×) ----------
  const VW = 860, VH = 440, S = 10, OX = 310, OY = 80;
  const P = (x, y) => [OX + x * S, OY + y * S];
  const pts = (...v) => v.map((p) => P(...p).join(',')).join(' ');
  const T = [12, 3], RT = [20, 7.5], RB = [20, 16.5], B = [12, 21], LB = [4, 16.5], LT = [4, 7.5], C = [12, 12];
  const HEX = pts(T, RT, RB, B, LB, LT);
  const CENTER = P(...C);

  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs = {}, parent = null) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const t = (s) => (window.vigiaI18n ? window.vigiaI18n.t(s) : s);
  const fmt = (s, ...a) => t(s).replace(/\{(\d+)\}/g, (_, n) => a[n]);

  // ---------- textos del PC ----------
  function lines(kind) {
    if (!data) return null;
    const clean = (n) => String(n || '').replace(/\((R|TM|tm|r)\)|®|™/g, '').replace(/\s+\d+-Core Processor$/i, '')
      .replace(/\s+Processor$/i, '').replace(/^(NVIDIA|AMD|Intel)\s+(?=(GeForce|Radeon|Arc|Core|Ryzen))/i, '$1 ').replace(/\s{2,}/g, ' ').trim();
    if (kind === 'cpu') {
      const c = data.cpu || {};
      return [clean(c.name), c.cores && c.threads ? fmt('{0} núcleos · {1} hilos', c.cores, c.threads) : ''];
    }
    if (kind === 'gpu') {
      const g = data.gpu;
      if (!g || !g.name) return [t('No detectada'), ''];
      return [clean(g.name), g.vramTotalGb ? fmt('{0} GB de VRAM', Math.round(g.vramTotalGb)) : ''];
    }
    const r = data.ram || {};
    const head = [r.totalGb ? `${Math.round(r.totalGb)} GB` : '', r.type || ''].filter(Boolean).join(' ');
    return [head || t('Memoria'), r.speedMts ? `${r.speedMts} MT/s` : ''];
  }

  // Descifrado: cada letra baraja signos y se fija en orden, de izquierda a derecha.
  const GLYPHS = '0123456789ABCDEF';
  function decode(node, text, dur, now) {
    const n = text.length, t0 = now;
    const lock = [...text].map((_, i) => (i / Math.max(n, 1)) * dur * 0.75 + Math.random() * dur * 0.25);
    return (time) => {
      const e = time - t0;
      let out = '', done = true;
      for (let i = 0; i < n; i++) {
        const ch = text[i];
        if (ch === ' ' || e >= lock[i]) out += ch;
        else { done = false; out += e < 0 ? '\u2007' : GLYPHS[(Math.random() * 16) | 0]; }
      }
      if (!node.firstChild) node.appendChild(document.createTextNode(''));
      if (node.firstChild.nodeValue !== out) node.firstChild.nodeValue = out;
      return done;
    };
  }

  // easeInOut fuerte (curva del vuelo): calculada aquí para que escala y grosor de línea vayan juntos
  const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

  function run() {
    if (state === 'run') return;
    state = 'run';
    const shell = document.querySelector('.shell');
    const brand = document.querySelector('.brand svg');
    let finished = false;
    const anims = [];
    const timers = [];
    let raf = 0;
    const at = (ms, fn) => timers.push(setTimeout(() => { try { fn(); } catch (e) { end(); } }, ms));
    const A = (el, kf, opt) => { const a = el.animate(kf, { fill: 'forwards', ...opt }); anims.push(a); return a; };

    // ---------- escena ----------
    const layer = document.createElement('div');
    layer.className = 'intro';
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('translate', 'no');
    const grid = document.createElement('div');
    grid.className = 'intro-grid';
    layer.appendChild(grid);
    const svg = mk('svg', { viewBox: `0 0 ${VW} ${VH}`, class: 'intro-stage' }, layer);
    const defs = mk('defs', {}, svg);
    const pat = mk('pattern', { id: 'intro-hatch', width: '7', height: '7', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-30)' }, defs);
    mk('path', { d: 'M0 0V7', class: 'intro-hatch-line' }, pat);

    const cube = mk('g', { class: 'intro-cube' }, svg);
    const faceL = mk('polygon', { points: pts(LT, C, B, LB), class: 'intro-face' }, cube);
    const faceR = mk('polygon', { points: pts(C, RT, RB, B), class: 'intro-face' }, cube);
    const faceT = mk('polygon', { points: pts(T, RT, C, LT), class: 'intro-face' }, cube);
    const shock1 = mk('polygon', { points: HEX, class: 'intro-shock' }, svg);
    const shock2 = mk('polygon', { points: HEX, class: 'intro-shock is-2' }, svg);
    const edges = [
      mk('path', { d: `M${pts(T, RT, RB, B, LB, LT)}Z`.replace(/ /g, ' L'), class: 'intro-edge', pathLength: '1' }, cube),
      mk('path', { d: `M${pts(LT, C, RT)}`.replace(/ /g, ' L'), class: 'intro-edge', pathLength: '1' }, cube),
      mk('path', { d: `M${pts(C, B)}`.replace(/ /g, ' L'), class: 'intro-edge', pathLength: '1' }, cube),
    ];
    const lid = mk('polygon', { points: pts(T, RT, C, LT), class: 'intro-lid' }, cube);
    // Vigia Dev: la marca sale también aquí, para no confundirla con la pública
    const dev = mk('text', { x: 430, y: 432, 'text-anchor': 'middle', class: 'intro-dev' }, svg);
    dev.textContent = 'DEV';

    // Llamadas: memoria arriba, procesador abajo a la izquierda, gráfica abajo a la derecha.
    const avg = (...v) => { const p = v.map((q) => P(...q)); return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]; };
    const CALLS = [
      { kind: 'cpu', from: avg(LT, C, B, LB), path: (f) => `M${f} L338 344 L60 344`, x: 60, y: 344, anchor: 'start', face: faceL, at: 380 },
      { kind: 'gpu', from: avg(C, RT, RB, B), path: (f) => `M${f} L522 344 L800 344`, x: 800, y: 344, anchor: 'end', face: faceR, at: 520 },
      { kind: 'ram', from: avg(T, RT, C, LT), path: (f) => `M${f} L430 74`, x: 430, y: 62, anchor: 'middle', face: faceT, at: 660, top: true },
    ];
    for (const c of CALLS) {
      c.g = mk('g', { class: 'intro-call' }, svg);
      c.line = mk('path', { d: c.path(c.from.join(' ')), class: 'intro-lead', pathLength: '1' }, c.g);
      c.dot = mk('circle', { cx: c.from[0], cy: c.from[1], r: '4', class: 'intro-dot' }, c.g);
      const ny = c.top ? c.y - 34 : c.y + 30, sy = c.top ? c.y - 12 : c.y + 52;
      c.name = mk('text', { x: c.x, y: ny, 'text-anchor': c.anchor, class: 'intro-name' }, c.g);
      c.sub = mk('text', { x: c.x, y: sy, 'text-anchor': c.anchor, class: 'intro-sub' }, c.g);
    }
    document.body.appendChild(layer);

    // ---------- tiempo ----------
    const decoders = [];
    const startCall = (c) => {
      A(c.dot, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.8)', opacity: 1, offset: 0.45 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: OUT });
      A(c.line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 420, easing: OUT, delay: 60 });
      A(c.face, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: OUT });
      const write = () => {
        const l = lines(c.kind);
        if (!l || c.written) return;
        if (l[0].length > 38) l[0] = l[0].slice(0, 37).trimEnd() + '…';
        c.written = true;
        const now = performance.now() + 180;
        decoders.push(decode(c.name, l[0], 560, now), decode(c.sub, l[1], 520, now + 120));
      };
      write();
      c.retry = write;
    };
    onData = () => CALLS.forEach((c) => c.started && c.retry && c.retry());
    const tick = (time) => {
      for (let i = decoders.length - 1; i >= 0; i--) if (decoders[i](time)) decoders.splice(i, 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    A(grid, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: OUT });
    edges.forEach((e, i) => A(e, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 620 - i * 120, delay: i * 140, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }));
    CALLS.forEach((c) => at(c.at, () => { c.started = true; startCall(c); }));

    // la tapa cae y cierra el cubo
    at(1180, () => {
      A(lid, [{ transform: 'translateY(-96px)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translateY(0)', opacity: 1 }],
        { duration: 250, easing: 'cubic-bezier(0.6, 0, 0.9, 0.4)' });
    });
    at(1430, () => {
      A(cube, [{ transform: 'scale(1, 1)' }, { transform: 'scale(1.035, 0.94)', offset: 0.35 }, { transform: 'scale(1, 1)' }], { duration: 300, easing: OUT });
      A(shock1, [{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(2.15)', opacity: 0 }], { duration: 720, easing: OUT });
      A(shock2, [{ transform: 'scale(1)', opacity: 0.55 }, { transform: 'scale(3.1)', opacity: 0 }], { duration: 980, delay: 70, easing: OUT });
      A(grid, [{ filter: 'brightness(1)' }, { filter: 'brightness(2.2)', offset: 0.15 }, { filter: 'brightness(1)' }], { duration: 700, easing: 'ease-out' });
    });

    // salida: llamadas fuera, el cubo vuela al logo de la barra, la app se abre en hexágono
    at(1720, () => {
      for (const c of CALLS) A(c.g, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' });
      A(dev, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' });
      for (const f of [faceL, faceR, faceT]) A(f, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in' });
    });
    at(1800, () => fly(700));

    function fly(dur) {
      const stage = svg.getBoundingClientRect();
      const k = stage.width / VW;
      const W = innerWidth, H = innerHeight;
      // destino: la caja 24×24 del logo de la barra (el cubo del escenario es esa caja a S×)
      const r = brand ? brand.getBoundingClientRect() : { left: 26, top: 22, width: 22, height: 22 };
      const f = r.width / (24 * S * k);
      const tx = r.left - stage.left - f * OX * k, ty = r.top - stage.top - f * OY * k;
      const target = (2 / 24) * r.width;   // grosor de la línea del logo en píxeles (stroke-width 2 en app.css)
      const N = 24, kf = [], kfEdge = [];
      for (let i = 0; i <= N; i++) {
        const e = ease(i / N), s = 1 + (f - 1) * e;
        kf.push({ transform: `translate(${tx * e}px, ${ty * e}px) scale(${s})`, offset: i / N });
        kfEdge.push({ strokeWidth: ((2.2 + (target - 2.2) * e) / (k * s)).toFixed(3), offset: i / N });
      }
      svg.style.transformOrigin = '0 0';
      A(svg, kf, { duration: dur, easing: 'linear' });
      edges.forEach((e) => A(e, kfEdge, { duration: dur, easing: 'linear' }));
      A(grid, [{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.6, easing: 'ease-in' });
      if (shell) {
        const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 1.7;
        const hex = (rad) => `polygon(${[-90, -30, 30, 90, 150, 210].map((d) => {
          const a = (d * Math.PI) / 180;
          return `${(cx + rad * Math.cos(a)).toFixed(1)}px ${(cy + rad * Math.sin(a)).toFixed(1)}px`;
        }).join(', ')})`;
        // el hexágono termina de abrir justo cuando el cubo llega a su sitio
        A(shell, [{ clipPath: hex(0) }, { clipPath: hex(R) }], { duration: dur, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
      }
      at(dur + 160, end);
    }

    // saltar: lo que quede se resuelve en 220 ms
    const skip = (e) => {
      if (finished) return;
      if (e && e.type === 'keydown') e.preventDefault();
      finished = true;
      timers.forEach(clearTimeout);
      A(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' });
      if (shell) {
        anims.forEach((a) => { if (a.effect && a.effect.target === shell) a.cancel(); });
        root.classList.remove('intro-on');
        A(shell, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
      }
      setTimeout(cleanup, 240);
    };
    function end() { if (!finished) { finished = true; cleanup(); } }
    function cleanup() {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      removeEventListener('pointerdown', skip, true);
      removeEventListener('keydown', skip, true);
      root.classList.remove('intro-on');
      anims.forEach((a) => { try { a.cancel(); } catch { /* ya terminada */ } });
      layer.remove();
      onData = null;
      state = 'done';
      window.dispatchEvent(new Event('vigia-intro-end'));
    }
    addEventListener('pointerdown', skip, true);
    addEventListener('keydown', skip, true);
    timers.push(setTimeout(end, 4500));   // pase lo que pase, la app nunca se queda tapada
  }
})();
