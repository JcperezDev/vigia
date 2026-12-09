// Uso: node tools/landing-install-test.js <carpeta de salida> [carpeta de la release, por defecto out/<version del csproj>]
// Prueba de landing/install.ps1 (instalar con un comando) tal como lo usa la gente: `irm <url> | iex`, en Windows PowerShell 5.1
// y en PowerShell 7 si está, y la línea de la web (`powershell -c "irm <url> | iex"`) pegada en cmd y en cada PowerShell. Todo contra un servidor de este PC; no se abre el instalador ni se instala nada.
// La copia que se sirve solo cambia dos cosas, y la prueba falla si no las encuentra exactamente una vez: la dirección de
// descarga (a 127.0.0.1) y `Start-Process` (por una línea que escribe «ABRIRIA»).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const repo = path.resolve(__dirname, '..');
const outDir = path.resolve(process.argv[2] || path.join(repo, 'out', 'landing-install-test'));
const ver = /<Version>([^<]+)</.exec(fs.readFileSync(path.join(repo, 'app/Vigia/Vigia.csproj'), 'utf8'))[1];
const rel = path.resolve(process.argv[3] || path.join(repo, 'out', ver));
const results = []; let fails = 0;
const check = (ok, name, extra = '') => { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!ok) fails++; };
const PORT = 9361;

const raw = fs.readFileSync(path.join(repo, 'landing/install.ps1'));
const src = raw.toString('latin1');
check(raw.every((b) => b === 13 || b === 10 || (b >= 32 && b < 127)), 'el script es solo ASCII (cualquier PowerShell lo lee igual)');
check(!/[^\r]\n/.test(src), 'fin de línea CRLF');
const BASE = "'https://github.com/JcperezDev/vigia/releases/latest/download'";
check(src.split(BASE).length === 2, 'una sola dirección de descarga, la de GitHub');
check(src.split('Start-Process').length === 2 && /Start-Process -FilePath \$exe\r\n/.test(src), 'un solo Start-Process, sin argumentos ni -Verb');
check(src.indexOf('Get-FileHash') < src.indexOf('Start-Process') && src.indexOf('$got -ne $want') < src.indexOf('Start-Process'), 'la huella se comprueba antes de abrir');
for (const bad of ['Set-MpPreference', 'Add-MpPreference', 'RunAs', 'ExecutionPolicy', 'Unblock-File', 'Zone.Identifier', 'SmartScreen', 'EnableLUA', 'Set-ItemProperty', 'New-ItemProperty', 'reg add', 'EncodedCommand', 'WindowStyle', 'VIGIA_'])
  check(!src.includes(bad), `no toca protecciones ni lleva ganchos: sin «${bad}»`);
check((src.match(/https?:\/\/[^\s'"]+/g) || []).every((u) => /^https:\/\/(github\.com\/JcperezDev\/vigia\/|vigiaos\.vercel\.app)/.test(u)), 'solo nombra GitHub de Vigia y la web');

const served = src.replace(BASE, `'http://127.0.0.1:${PORT}/CASO'`).replace('Start-Process -FilePath $exe', "Write-Host ('ABRIRIA ' + $exe)");
check(served !== src && served.includes('ABRIRIA') && served.includes('/CASO'), 'la copia de prueba cambió las dos líneas');

const setup = fs.readFileSync(path.join(rel, 'Vigia-Setup.exe'));
const manifest = fs.readFileSync(path.join(rel, 'vigia-manifest.json'));
const man = JSON.parse(manifest.toString('utf8').replace(/^\uFEFF/, ''));
const sha = crypto.createHash('sha256').update(setup).digest('hex').toUpperCase();
check(sha === man.puente.sha256.toUpperCase() && setup.length === man.puente.size, `la release de prueba (${ver}) es coherente: Vigia-Setup.exe = manifiesto`);
const bad = Buffer.from(setup); bad[bad.length - 100] ^= 1;   // mismo tamaño, un bit distinto
const hits = [];
const srv = http.createServer((q, s) => {
  hits.push(q.url);
  const m = /^\/(bueno|cambiado|corto|sinexe|sinman)\/(install\.ps1|vigia-manifest\.json|Vigia-Setup\.exe)$/.exec(q.url);
  if (!m) { s.writeHead(404); s.end(); return; }
  const [, c, f] = m;
  if (f === 'install.ps1') { s.writeHead(200, { 'content-type': 'text/plain' }); s.end(served.replace('/CASO', '/' + c)); return; }
  if (f === 'vigia-manifest.json') { if (c === 'sinman') { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': 'application/json' }); s.end(manifest); return; }
  if (c === 'sinexe') { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'content-type': 'application/octet-stream' });
  s.end(c === 'cambiado' ? bad : c === 'corto' ? setup.subarray(0, setup.length - 1000) : setup);
});

const tmp = path.join(outDir, 'temp');
const shells = [['Windows PowerShell 5.1', path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')]];
const p7 = ['C:/Program Files/PowerShell/7/pwsh.exe', path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WindowsApps/pwsh.exe')].find((f) => fs.existsSync(f));
if (p7) shells.push(['PowerShell 7', p7]);
const run = (exe, c) => {
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  // exactamente lo que pega la gente, más lo que la prueba necesita ver después
  const cmd = `irm http://127.0.0.1:${PORT}/${c}/install.ps1 | iex; 'MODO=' + $ExecutionContext.SessionState.LanguageMode; `
    + `Get-ChildItem -LiteralPath $env:TEMP -Recurse -File | ForEach-Object { 'QUEDA=' + $_.Name + '|' + $_.Length + '|marca=' + [bool](Get-Item -LiteralPath $_.FullName -Stream Zone.Identifier -ErrorAction SilentlyContinue) }`;
  // sin spawnSync: pararía también al servidor de esta prueba, que vive en este mismo proceso
  return new Promise((res) => {
    const ch = spawn(exe, ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TEMP: tmp, TMP: tmp } });
    let out = ''; ch.stdout.on('data', (d) => { out += d; }); ch.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { out += '\nTIEMPO AGOTADO'; ch.kill(); }, 90000);
    ch.on('close', (rc) => { clearTimeout(timer); res({ out, rc }); });
    ch.on('error', (e) => { clearTimeout(timer); res({ out: out + '\nNO ARRANCA: ' + e.message, rc: -1 }); });
  });
};

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
  try {
    for (const [name, exe] of shells) {
      const log = [];
      let r = await run(exe, 'bueno'); log.push('--- bueno', r.out);
      check(r.out.includes(sha) && /ABRIRIA .*Vigia-Setup-[0-9a-f]{32}\\Vigia-Setup\.exe/.test(r.out), `${name}: archivo publicado → comprueba la huella y abriría el instalador`, r.out.trim().split(/\r?\n/).slice(0, 2).join(' / ').slice(0, 160));
      check(new RegExp(`QUEDA=Vigia-Setup\\.exe\\|${setup.length}\\|marca=False`).test(r.out), `${name}: el instalador bajado queda entero y SIN la marca de Internet (la que hace salir el aviso azul)`, (r.out.match(/QUEDA=Vigia-Setup.*/) || [''])[0].trim());
      check(/MODO=FullLanguage/.test(r.out), `${name}: probado en modo de lenguaje completo (no el restringido de Smart App Control)`);
      for (const [c, why] of [['cambiado', 'un bit distinto'], ['corto', 'recortado']]) {
        r = await run(exe, c); log.push('--- ' + c, r.out);
        check(!r.out.includes('ABRIRIA') && !/QUEDA=/.test(r.out) && r.out.includes(sha), `${name}: instalador ${why} → no abre nada, lo borra y enseña la huella publicada`, r.out.trim().split(/\r?\n/)[1] || '');
      }
      for (const c of ['sinexe', 'sinman']) {
        r = await run(exe, c); log.push('--- ' + c, r.out);
        check(!r.out.includes('ABRIRIA') && !/QUEDA=/.test(r.out) && /vigiaos\.vercel\.app/.test(r.out), `${name}: falla la descarga (${c}) → no abre nada, no deja restos y dice dónde bajarlo`);
      }
      fs.writeFileSync(path.join(outDir, `salida-${name.replace(/[^A-Za-z0-9]+/g, '-')}.txt`), log.join('\n'));
    }
    // la línea que copia la web, tal cual (solo cambia la dirección): `powershell -c "irm … | iex"` pegada en cmd y en cada PowerShell
    const PASTED = `powershell -c "irm http://127.0.0.1:${PORT}/bueno/install.ps1 | iex"`;
    const web = /<code id="install-cmd"[^>]*>([^<]+)<\/code>/.exec(fs.readFileSync(path.join(repo, 'landing/index.html'), 'utf8'));
    check(!!web && web[1] === PASTED.replace(`http://127.0.0.1:${PORT}/bueno/`, 'https://vigiaos.vercel.app/'), 'la línea probada es la de la web con otra dirección', web ? web[1] : 'sin <code id="install-cmd">');
    const paste = (exe, args, verbatim) => new Promise((res) => {
      fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
      const ch = spawn(exe, args, { windowsHide: true, windowsVerbatimArguments: verbatim, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TEMP: tmp, TMP: tmp } });
      let out = ''; ch.stdout.on('data', (d) => { out += d; }); ch.stderr.on('data', (d) => { out += d; });
      const timer = setTimeout(() => { out += '\nTIEMPO AGOTADO'; ch.kill(); }, 90000);
      ch.on('close', (rc) => { clearTimeout(timer); res({ out, rc }); });
      ch.on('error', (e) => { clearTimeout(timer); res({ out: out + '\nNO ARRANCA: ' + e.message, rc: -1 }); });
    });
    const terms = [['cmd', path.join(process.env.SystemRoot, 'System32/cmd.exe'), ['/d', '/s', '/c', `"${PASTED}"`], true],
      ...shells.map(([n, e]) => [n, e, ['-NoProfile', '-NonInteractive', '-Command', PASTED], false])];
    const plog = [];
    for (const [name, exe, args, verbatim] of terms) {
      const r = await paste(exe, args, verbatim); plog.push('--- ' + name, r.out);
      const got = fs.readdirSync(tmp, { recursive: true }).map(String).filter((f) => /Vigia-Setup\.exe$/.test(f)).map((f) => fs.statSync(path.join(tmp, f)).size);
      check(r.out.includes(sha) && /ABRIRIA .*Vigia-Setup-[0-9a-f]{32}\\Vigia-Setup\.exe/.test(r.out) && got.length === 1 && got[0] === setup.length, `pegada en ${name}: baja el instalador entero, comprueba la huella y lo abriría`, r.out.trim().split(/\r?\n/).slice(0, 2).join(' / ').slice(0, 160));
    }
    fs.writeFileSync(path.join(outDir, 'salida-pegada.txt'), plog.join('\n'));
    check(hits.every((u) => /^\/(bueno|cambiado|corto|sinexe|sinman)\//.test(u)), 'el script solo pidió el manifiesto y el instalador', `${hits.length} peticiones`);
  } catch (e) { check(false, 'excepción', e.message); }
  finally { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  fs.writeFileSync(path.join(outDir, 'resultado.txt'), results.join('\n'));
  console.log(results.join('\n')); console.log(`${results.length - fails} OK, ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
})();
