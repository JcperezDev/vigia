// Pruebas de instalación, actualización y migración de Puente, sin tocar el PC de verdad.
// Fixtures >= 0.21.12 por el nuevo piso. El Run histórico de PUENTE_TEST NO certifica las tareas elevadas nativas.
//
//   node tools/installer-test.js
//
// Usa la compilación de pruebas (out/installer-test/Installer-test.exe, con -p:PuenteTest=true), que solo instala en
// carpetas %TEMP%\vigia-test-xxxxxxxx, escribe el registro en HKCU\Software\Vigia-test\<carpeta>, no toca el
// Programador de tareas ni pide UAC, y acepta una clave pública de prueba. Los paquetes son un Vigia de mentira
// (tools/installer-test/fake-vigia) firmado con una clave hecha aquí mismo en %TEMP%; la clave de publicar no se usa.
// Al terminar se borra todo lo que se creó. Sale con 1 si algo falla.
'use strict';
const { spawnSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const repo = path.resolve(__dirname, '..');
const PT = process.env.PUENTE_TEST_EXE || path.join(repo, 'out', 'installer-test', 'Installer-test.exe');   // PUENTE_TEST_EXE: probar otro Puente (p. ej. uno anterior)
const PUBLIC_PUENTE = path.join(repo, 'app', 'Puente', 'bin', 'Release', 'net10.0', 'win-x64', 'Puente.exe');
const TEMP = fs.realpathSync.native(process.env.TEMP);   // ruta larga (sin el nombre corto 8.3): así la escribe Puente
const DOTNET = path.join(process.env.DOTNET_ROOT || path.join(process.env.USERPROFILE, '.dotnet'), 'dotnet.exe');
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');

// Sin PUENTE_TEST_EXE se compila siempre el Puente de pruebas desde el código actual: una compilación vieja que ya
// estaba en out/installer-test hacía pasar las pruebas con el Puente de antes, sin los cambios que se querían probar.
if (!process.env.PUENTE_TEST_EXE) {
  const b = require('child_process').spawnSync(DOTNET, ['build', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64',
    '-p:PuenteTest=true', '-o', path.dirname(PT), '-v:q', '-nologo', '-nodeReuse:false'], { encoding: 'utf8', windowsHide: true });
  if (b.status !== 0) { console.error('no compiló el Puente de pruebas\n' + (b.stdout || '') + (b.stderr || '')); process.exit(2); }
}
if (!fs.existsSync(PT)) { console.error('Falta ' + PT + ' (dotnet build app/Puente/Puente.csproj -c Release -r win-x64 -p:PuenteTest=true -o out/installer-test)'); process.exit(2); }
{
  const want = /<Version>([\d.]+)<\/Version>/.exec(fs.readFileSync(path.join(repo, 'app', 'Puente', 'Puente.csproj'), 'utf8'))[1];
  const got = require('child_process').spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${PT}').VersionInfo.FileVersion`], { encoding: 'utf8', windowsHide: true }).stdout.trim();
  console.log('Puente de pruebas: ' + PT + ' (' + got + ')');
  if (!process.env.PUENTE_TEST_EXE && !got.startsWith(want)) { console.error('el Puente de pruebas es ' + got + ', no el ' + want + ' del código'); process.exit(2); }
}
// Instala en carpetas protegidas y pone de dueño a Administradores, como el instalador real (que pide UAC): sin permisos no se puede probar.
{ const r = require('child_process').spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.SecurityIdentifier]'S-1-5-32-544')"], { encoding: 'utf8', windowsHide: true });
  if (!/True/.test(r.stdout || '')) { console.error('installer-test necesita una consola de administrador (instala como el instalador real). No se probó.'); process.exit(2); } }

let ok = 0, fail = 0;
const fails = [];
function check(cond, what, extra) {
  if (cond) { ok++; console.log('OK   ' + what); }
  else { fail++; fails.push(what); console.log('FAIL ' + what + (extra ? '\n       ' + String(extra).trim().split('\n').slice(-6).join('\n       ') : '')); }
}
const rnd = () => crypto.randomBytes(4).toString('hex');
const work = path.join(TEMP, 'vigia-ptwork-' + rnd());
fs.mkdirSync(work);
const made = [];   // carpetas vigia-test-* que hay que borrar
function testDir() { const d = path.join(TEMP, 'vigia-test-' + rnd()); fs.mkdirSync(d); made.push(d); return d; }
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function sh(exe, args, opt = {}) {
  const r = spawnSync(exe, args, { encoding: 'utf8', timeout: 240000, windowsHide: true, ...opt });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), err: r.error };
}
function reg(args) { return sh('reg.exe', args); }

// ------------------------------------------------------------------ preparación: claves y paquetes de prueba

const keyA = path.join(work, 'claves', 'prueba.pem');
const keyB = path.join(work, 'claves', 'otra.pem');
const genA = sh(PT, ['--genkey', keyA]);
const genB = sh(PT, ['--genkey', keyB]);
const pub = genA.out.trim().split(/\r?\n/).pop();
if (genA.code !== 0 || genB.code !== 0 || !/^[A-Za-z0-9+/=]{60,}$/.test(pub)) { console.error('no se pudo crear la clave de prueba\n' + genA.out + genB.out); process.exit(2); }

const fakeSrc = path.join(work, 'fake-src');
fs.cpSync(path.join(repo, 'tools', 'installer-test', 'fake-vigia'), fakeSrc, { recursive: true });
const fakes = {};
for (const v of ['0.20.17', '0.21.12', '0.21.13', '0.21.14', '0.22.0']) {
  const out = path.join(work, 'fake', v);
  const b = sh(DOTNET, ['build', path.join(fakeSrc, 'FakeVigia.csproj'), '-c', 'Release', '-p:Version=' + v, '-o', out, '-v:q', '-nologo', '-nodeReuse:false']);
  if (b.code !== 0) { console.error('no compiló el Vigia de prueba ' + v + '\n' + b.out); process.exit(2); }
  fs.rmSync(path.join(out, 'Vigia.pdb'), { force: true });
  fakes[v] = out;
}

/** Carpeta «sin conexión» con el zip, su firma y el manifiesto firmado de la versión v. */
function pkg(v, o = {}) {
  const dir = path.join(work, 'pkg', v + (o.tag ? '-' + o.tag : ''));
  const files = path.join(work, 'pkgsrc', v + (o.tag ? '-' + o.tag : ''));
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(fakes[v], files, { recursive: true });
  if (o.broken) fs.writeFileSync(path.join(files, 'romper.txt'), 'x');
  const zip = path.join(dir, `Vigia-${v}-win-x64.zip`);
  const names = fs.readdirSync(files);
  const t = sh(TAR, ['-a', '-c', '-f', zip, '-C', files, ...names]);
  if (t.code !== 0) throw new Error('tar: ' + t.out);
  if (o.before) o.before(dir);
  const m = sh(PT, ['--manifest', dir, v, ...(o.min ? [o.min] : [])]);
  if (m.code !== 0) throw new Error('--manifest: ' + m.out);
  const key = o.key || keyA;
  const pu = path.join(dir, 'Puente.exe');
  for (const f of [zip, ...(fs.existsSync(pu) ? [pu] : []), path.join(dir, 'vigia-manifest.json')]) {
    const s = sh(PT, ['--sign', f, key]);
    if (s.code !== 0) throw new Error('--sign: ' + s.out);
  }
  if (o.after) o.after(dir, zip);
  return dir;
}

function env(root, local) {
  return { ...process.env, PUENTE_TEST_ROOT: root, PUENTE_TEST_LOCAL: local, PUENTE_TEST_PUBKEY: pub };
}
function puente(t, args) { return sh(PT, args, { env: env(t.root, t.local) }); }
function install(t, dir, extra = []) { return puente(t, ['--offline', dir, '--quiet', '--yes', ...extra]); }
function state(t) { try { return JSON.parse(fs.readFileSync(path.join(t.root, 'estado.json'), 'utf8')); } catch { return {}; } }
function newPc() { const t = { root: testDir(), local: testDir() }; fs.rmdirSync(t.root); return t; }   // Program Files de prueba aún sin crear
const regBase = t => 'HKCU\\Software\\Vigia-test\\' + path.basename(t.root);
function runValue(t) {
  const r = reg(['query', regBase(t) + '\\Run', '/v', 'Vigia']);
  const m = /Vigia\s+REG_SZ\s+(.+)/.exec(r.out);
  return m ? m[1].trim() : null;
}
const vexe = (t, v) => path.join(t.root, 'versiones', v, 'Vigia.exe');
function readLog(t) { try { const d = path.join(t.root, '_registros'); return fs.readdirSync(d).map(f => fs.readFileSync(path.join(d, f), 'utf8')).join('\n'); } catch { return ''; } }
function asUser(file) { const r = sh(PT, ['--as-user', file]); return { n: r.code, out: r.out }; }

const P = {
  v210: pkg('0.21.12'), v211: pkg('0.21.13'), v220min: pkg('0.22.0', { min: '0.22.0' }),
  broken212: pkg('0.21.14', { broken: true, tag: 'rota' }),
  tamperZip: pkg('0.21.14', { tag: 'zip-cambiado', after: (d, zip) => fs.appendFileSync(zip, 'x') }),
  otherKey: pkg('0.21.14', { tag: 'otra-clave', key: keyB }),
  tamperMan: pkg('0.21.14', {
    tag: 'manifiesto-cambiado', after: d => {
      const f = path.join(d, 'vigia-manifest.json');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('"0.21.14"', '"0.21.15"'));
    },
  }),
  legacyOld: pkg('0.20.17'),
  brokenSame: pkg('0.21.13', { broken: true, tag: 'rota' }),
  brokenMin: pkg('0.22.0', { min: '0.22.0', broken: true, tag: 'rota-min' }),
};
// Puente de prueba con un número más alto que el de app/Puente/Puente.csproj (PN): para ver que el cambio de Puente es transaccional
const PN = (() => { const m = /<Version>(\d+)\.(\d+)\.(\d+)<\/Version>/.exec(fs.readFileSync(path.join(repo, 'app', 'Puente', 'Puente.csproj'), 'utf8')); return `${m[1]}.${m[2]}.${+m[3] + 1}`; })();
const PNrx = new RegExp(PN.replace(/\./g, '\\.'));
const pt202Dir = path.join(work, 'pt202');
{
  // publish: un solo .exe autocontenido, como el Puente.exe que se publica (copiado solo, tiene que arrancar)
  const b = sh(DOTNET, ['publish', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64', '-p:PuenteTest=true', '-p:Version=' + PN,
    '-o', pt202Dir, '-v:q', '-nologo', '-nodeReuse:false']);
  if (b.code !== 0) { console.error('no compiló el Puente ' + PN + ' de prueba\n' + b.out); process.exit(2); }
}
const PT202 = path.join(pt202Dir, 'Installer-test.exe');
// El mismo número PN pero otra compilación: como un Puente de candidata local que luego se publica cambiado
const pt202bDir = path.join(work, 'pt202b');
{
  const b = sh(DOTNET, ['publish', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64', '-p:PuenteTest=true', '-p:Version=' + PN,
    '-p:SourceRevisionId=otra-compilacion', '-o', pt202bDir, '-v:q', '-nologo', '-nodeReuse:false']);
  if (b.code !== 0) { console.error('no compiló el segundo Puente ' + PN + ' de prueba\n' + b.out); process.exit(2); }
}
const PT202B = path.join(pt202bDir, 'Installer-test.exe');
/** Paquete que además trae un Puente.exe (el PN de prueba), firmado como en una publicación. */
function pkgP(v, o = {}) {
  return pkg(v, { ...o, before: d => { fs.copyFileSync(PT202, path.join(d, 'Puente.exe')); } });
}
const noManifest = path.join(work, 'pkg', 'sin-manifiesto');
fs.mkdirSync(noManifest, { recursive: true });
fs.copyFileSync(path.join(P.v210, 'Vigia-0.21.12-win-x64.zip'), path.join(noManifest, 'Vigia-0.21.12-win-x64.zip'));

try {
  // ---------------------------------------------------------------- argumentos
  console.log('--- argumentos');
  const bogus = sh(PT, ['--bogus'], { env: env(testDir(), testDir()) });
  check(bogus.code === 2, 'un argumento desconocido se rechaza (no acaba en instalar)', bogus.out);
  if (fs.existsSync(PUBLIC_PUENTE)) {
    const pfBefore = fs.existsSync(path.join(process.env.ProgramFiles, 'Vigia'));
    const b2 = sh(PUBLIC_PUENTE, ['--bogus']);
    check(b2.code === 2 && fs.existsSync(path.join(process.env.ProgramFiles, 'Vigia')) === pfBefore,
      'la Puente publicada tampoco instala con un argumento desconocido', b2.out);
    const b3 = sh(PUBLIC_PUENTE, ['--as-user', 'x']);
    check(b3.code === 2, 'la Puente publicada no tiene los comandos de prueba', b3.out);
  }

  // ---------------------------------------------------------------- instalación nueva
  console.log('--- instalación nueva');
  const A = newPc();
  let r = install(A, P.v210);
  let s = state(A);
  check(r.code === 0 && s.current === '0.21.12', 'instala la 0.21.12 en una carpeta nueva', r.out);
  check(fs.existsSync(vexe(A, '0.21.12')) && fs.existsSync(path.join(A.root, 'versiones', '0.21.12', '.vigia-archivos.json')), 'cada versión en versiones\\<ver> con su lista de huellas');
  check(fs.existsSync(path.join(A.root, 'Vigia-Setup.exe')), 'Puente queda dentro de la carpeta protegida');
  // si algo del PC reacciona a la instalación (p. ej. el panel del driver), el registro dice en qué paso y quién lo abrió
  { const lg = readLog(A);
    check(/paso: sensores \(\d\d:\d\d:\d\d\.\d{3}\)/.test(lg) && /paso: accesos \(/.test(lg) && /paso: inicio con Windows \(/.test(lg)
      && /procesos nuevos al activar: /.test(lg), 'el registro anota cada paso con milisegundos y los procesos que aparecieron', lg); }
  check(!fs.existsSync(path.join(A.root, 'versiones', '0.21.12.preparando')) && !fs.existsSync(path.join(A.root, 'diario.json')), 'no quedan ni la carpeta de preparación ni el diario');
  check(fs.existsSync(path.join(A.root, '_accesos', 'Inicio', 'Vigia.lnk')) && fs.existsSync(path.join(A.root, '_accesos', 'Escritorio', 'Vigia.lnk')), 'accesos directos en Escritorio e Inicio (de prueba)');
  // Los accesos se escriben con IShellLinkW (sin PowerShell oculto): que de verdad apunten a la Vigia instalada.
  for (const where of ['Inicio', 'Escritorio']) {
    const lnk = path.join(A.root, '_accesos', where, 'Vigia.lnk');
    const q = s => "'" + s.replace(/'/g, "''") + "'";
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `$k=(New-Object -ComObject WScript.Shell).CreateShortcut(${q(lnk)}); $k.TargetPath; $k.WorkingDirectory; $k.Description`], { encoding: 'utf8', windowsHide: true });
    const [tp, wd, desc] = (r.stdout || '').trim().split(/\r?\n/);
    check(/\\Vigia\.exe$/i.test(tp || '') && fs.existsSync(tp) && path.dirname(tp).toLowerCase() === (wd || '').toLowerCase() && desc === 'Vigia',
      `acceso de ${where}: apunta a Vigia.exe instalada, con su carpeta y descripción`, r.stdout + r.stderr);
  }
  const un = reg(['query', regBase(A) + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vigia', '/v', 'UninstallString']);
  check(/--uninstall/.test(un.out), 'queda registrada en Apps con Puente --uninstall', un.out);
  check(runValue(A) === null, 'sin pedirlo no activa el inicio con Windows');

  console.log('--- datos de uso al instalar (privacidad.json, lo lee Vigia)');
  const priv = t => { try { return JSON.parse(fs.readFileSync(path.join(t.root, 'privacidad.json'), 'utf8')); } catch { return null; } };
  { const p = priv(A);
    check(p && p.reportes === true && typeof p.fecha === 'string' && !isNaN(Date.parse(p.fecha)), 'sin ventana, la primera instalación deja los datos de uso como vienen (encendidos)', JSON.stringify(p)); }
  {
    const N = newPc();
    r = install(N, P.v210, ['--sin-datos']);
    const p = priv(N);
    check(r.code === 0 && state(N).current === '0.21.12' && p && p.reportes === false, '--sin-datos: instala con «No mandar datos» guardado', r.out + JSON.stringify(p));
    const pu = asUser(path.join(N.root, 'privacidad.json'));
    check(pu.n === 0 && /administrador=False/.test(pu.out), 'un usuario normal no puede cambiar la elección de datos de uso', pu.out);
    const antes = fs.readFileSync(path.join(N.root, 'privacidad.json'), 'utf8');
    r = install(N, P.v211);
    check(r.code === 0 && fs.readFileSync(path.join(N.root, 'privacidad.json'), 'utf8') === antes, 'actualizar no vuelve a preguntar ni cambia lo elegido', r.out);
    r = puente(N, ['--uninstall', '--quiet', '--yes']);
    check(!fs.existsSync(path.join(N.root, 'privacidad.json')), 'quitar Vigia se lleva también privacidad.json', r.out);
  }

  console.log('--- nombre del instalador (Puente.exe hasta 2.0.10, Vigia-Setup.exe desde 2.0.11)');
  check(fs.existsSync(path.join(A.root, 'Vigia-Setup.exe')) && !fs.existsSync(path.join(A.root, 'Puente.exe')), 'el instalador queda como Vigia-Setup.exe, sin Puente.exe');
  check(fs.existsSync(path.join(A.root, '_accesos', 'Inicio', 'Instalador de Vigia.lnk')) && !fs.existsSync(path.join(A.root, '_accesos', 'Inicio', 'Puente (actualizar Vigia).lnk')), 'en Inicio: «Instalador de Vigia», no «Puente (actualizar Vigia)»');
  check(/Vigia-Setup\.exe" --uninstall/.test(un.out), 'Apps quita Vigia con Vigia-Setup.exe', un.out);
  {
    const M = newPc();
    install(M, P.v210);
    // así quedaba una instalación de antes: Puente.exe y su acceso en Inicio
    fs.renameSync(path.join(M.root, 'Vigia-Setup.exe'), path.join(M.root, 'Puente.exe'));
    fs.renameSync(path.join(M.root, '_accesos', 'Inicio', 'Instalador de Vigia.lnk'), path.join(M.root, '_accesos', 'Inicio', 'Puente (actualizar Vigia).lnk'));
    // y así los accesos de cuando se llamó «VigiaPC» (0.21.20-0.21.22): en Escritorio e Inicio, más su instalador
    for (const where of ['Inicio', 'Escritorio']) fs.renameSync(path.join(M.root, '_accesos', where, 'Vigia.lnk'), path.join(M.root, '_accesos', where, 'VigiaPC.lnk'));
    fs.copyFileSync(path.join(M.root, '_accesos', 'Inicio', 'Puente (actualizar Vigia).lnk'), path.join(M.root, '_accesos', 'Inicio', 'Instalador de VigiaPC.lnk'));
    const r2 = install(M, P.v211);
    const un2 = reg(['query', regBase(M) + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vigia', '/v', 'UninstallString']);
    check(r2.code === 0 && fs.existsSync(path.join(M.root, 'Vigia-Setup.exe')) && !fs.existsSync(path.join(M.root, 'Puente.exe')) && /Vigia-Setup\.exe" --uninstall/.test(un2.out),
      'al actualizar una instalación de antes: Puente.exe pasa a Vigia-Setup.exe y Apps apunta al nuevo', r2.out + un2.out + readLog(M));
    check(fs.existsSync(path.join(M.root, '_accesos', 'Inicio', 'Instalador de Vigia.lnk')) && !fs.existsSync(path.join(M.root, '_accesos', 'Inicio', 'Puente (actualizar Vigia).lnk')),
      'y el acceso «Puente (actualizar Vigia)» se cambia por «Instalador de Vigia»');
    check(['Inicio', 'Escritorio'].every(w => fs.existsSync(path.join(M.root, '_accesos', w, 'Vigia.lnk')) && !fs.existsSync(path.join(M.root, '_accesos', w, 'VigiaPC.lnk')))
      && !fs.existsSync(path.join(M.root, '_accesos', 'Inicio', 'Instalador de VigiaPC.lnk')),
      'los accesos «VigiaPC» e «Instalador de VigiaPC» se cambian por los de Vigia, sin quedar repetidos ni perderse', fs.readdirSync(path.join(M.root, '_accesos', 'Inicio')).concat(fs.readdirSync(path.join(M.root, '_accesos', 'Escritorio'))).join(', '));
    { const dn = reg(['query', regBase(M) + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vigia', '/v', 'DisplayName']);
      check(/DisplayName\s+REG_SZ\s+Vigia\s*$/m.test(dn.out), 'en Apps sale como Vigia, en la misma entrada de siempre (Uninstall\\Vigia)', dn.out); }
    // un Puente.exe que no es nuestro no se borra
    fs.writeFileSync(path.join(M.root, 'Puente.exe'), 'no es Puente');
    install(M, P.v211, ['--repair']);
    check(fs.readFileSync(path.join(M.root, 'Puente.exe'), 'utf8') === 'no es Puente', 'un Puente.exe ajeno en la carpeta no se toca');
  }

  console.log('--- permisos (un usuario normal, token sin Administradores)');
  const ctl = path.join(A.local, 'control.txt'); fs.writeFileSync(ctl, 'x');
  let u = asUser(ctl);
  check(u.n === 4 && /administrador=False/.test(u.out), 'control: tu usuario sí escribe en su propia carpeta (la prueba distingue)', u.out);
  for (const f of [vexe(A, '0.21.12'), path.join(A.root, 'versiones', '0.21.12', 'Vigia.dll'), path.join(A.root, 'Vigia-Setup.exe'), path.join(A.root, 'estado.json')]) {
    u = asUser(f);
    check(u.n === 0 && /administrador=False/.test(u.out), 'un usuario normal no puede cambiar, renombrar, borrar ni poner DLL junto a ' + path.relative(A.root, f), u.out);
  }
  const ic = sh('icacls.exe', [A.root]).out;
  check(!/(Users|Usuarios|Authenticated Users|Usuarios autentificados|Everyone|Todos):\([^)]*\)?\((?:[^)]*[FMW]|.*\b(WD|AD|WA|WEA|DC)\b)/i.test(ic.split('\n').filter(l => /Users|Usuarios|Everyone|Todos/i.test(l)).join('\n').replace(/\(RX\)|\(OI\)|\(CI\)|\(IO\)/g, '')),
    'icacls: Usuarios/Todos solo leen y ejecutan en la raíz', ic);
  const acl = sh(PT, ['--acl-test']);
  if (acl.code === 2 && /necesita una consola de administrador/.test(acl.out)) console.log('SKIP Puente --acl-test: necesita consola de administrador (no cuenta como OK)');
  else check(acl.code === 0, 'Puente --acl-test (detecta permisos de más y enlaces dentro)', acl.out);

  console.log('--- actualizar, al día, versiones viejas');
  r = install(A, P.v210);
  check(r.code === 0 && state(A).current === '0.21.12', 'la misma versión: «al día», no reinstala', r.out);
  r = install(A, P.v211);
  s = state(A);
  check(r.code === 0 && s.current === '0.21.13' && s.previous === '0.21.12' && s.highest === '0.21.13', 'actualiza a la 0.21.13 y guarda la 0.21.12 como anterior', r.out);
  const before = JSON.stringify(state(A));
  r = install(A, P.v210);
  check(r.code !== 0 && JSON.stringify(state(A)) === before, 'un manifiesto viejo (0.21.12, bien firmado) no hace volver atrás', r.out);
  check(fs.readFileSync(path.join(A.root, '_registros', fs.readdirSync(path.join(A.root, '_registros'))[0]), 'utf8').includes('más vieja'), 'el motivo queda en el registro');

  console.log('--- integridad de lo descargado');
  for (const [k, what] of [['tamperZip', 'un zip cambiado después de firmarlo'], ['otherKey', 'un paquete firmado con otra clave'], ['tamperMan', 'un manifiesto editado (firma rota)'], ]) {
    r = install(A, P[k]);
    check(r.code !== 0 && JSON.stringify(state(A)) === before && !fs.existsSync(path.join(A.root, 'versiones', '0.21.14')) && !fs.existsSync(path.join(A.root, 'versiones', '0.21.15')),
      what + ' se rechaza y no se instala nada', r.out);
  }
  {   // relevo de clave: un Puente que confía en la actual y en la nueva acepta lo firmado con la nueva; uno que no, no
    const pubB = genB.out.trim().split(/\r?\n/).pop();
    const R = newPc();
    const relay = { env: { ...env(R.root, R.local), PUENTE_TEST_PUBKEY: pub + ';' + pubB } };
    const rr = sh(PT, ['--offline', P.otherKey, '--quiet', '--yes'], relay);
    check(rr.code === 0 && state(R).current === '0.21.14', 'relevo de clave: con la clave nueva en la lista, lo firmado con ella se instala', rr.out);
    const S = newPc();
    const rs = sh(PT, ['--offline', P.otherKey, '--quiet', '--yes'], { env: env(S.root, S.local) });
    check(rs.code !== 0 && !state(S).current, 'sin la clave nueva en la lista, lo mismo se rechaza', rs.out);
  }
  r = install(A, noManifest);
  check(r.code !== 0 && JSON.stringify(state(A)) === before, 'una versión sin manifiesto firmado (formato viejo) no se instala', r.out);
  const dl = path.join(A.root, '.descargas');
  check(!fs.existsSync(dl) || fs.readdirSync(dl).filter(f => /\.zip$/i.test(f)).length <= 1, 'las descargas viven en la carpeta protegida (.descargas)');
  if (fs.existsSync(dl)) { u = asUser(path.join(A.root, 'estado.json')); check(u.n === 0, 'un usuario normal no puede dejar nada en la raíz ni en .descargas (TOCTOU)', u.out); }

  console.log('--- Puente nuevo + zip que no vale (cambio transaccional de Puente)');
  {
    const ver = f => { const r2 = sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${f}').VersionInfo.FileVersion`]); return r2.out.trim(); };
    const T = newPc();
    install(T, P.v210); install(T, P.v211);
    const pe = path.join(T.root, 'Vigia-Setup.exe');
    const pHash = sha(pe), pVer = ver(pe);
    const st0 = JSON.stringify(state(T));
    const userData = path.join(T.local, 'mis-datos.txt'); fs.writeFileSync(userData, 'datos del usuario');
    // 1) el zip se cambió después de firmar: Puente no se toca
    r = install(T, pkgP('0.21.14', { tag: 'p202-zip-cambiado', after: (d, zip) => fs.appendFileSync(zip, 'x') }));
    check(r.code !== 0 && sha(pe) === pHash && !fs.existsSync(path.join(T.root, 'Vigia-Setup.old.exe')) && !fs.existsSync(path.join(T.root, 'diario.json')) && JSON.stringify(state(T)) === st0 && !fs.existsSync(path.join(T.root, 'versiones', '0.21.14')),
      'zip roto + Puente nuevo: no cambia Puente ni Vigia (antes cambiaba Puente y dejaba la versión vieja)', r.out + readLog(T));
    // 2) el zip va bien firmado pero el Puente nuevo no confía en la clave que firmó: Puente no se toca
    const pubB2 = genB.out.trim().split(/\r?\n/).pop();
    const okPkg = pkgP('0.21.14', { tag: 'p202-bien' });
    r = sh(PT, ['--offline', okPkg, '--quiet', '--yes'], { env: { ...env(T.root, T.local), PUENTE_TEST_CHILD_PUBKEY: pubB2 } });
    check(r.code !== 0 && sha(pe) === pHash && JSON.stringify(state(T)) === st0 && /no acepta esta publicación \(código 1\)/.test(r.out + readLog(T)),
      'un Puente nuevo que no aceptaría esta misma publicación no entra (la confianza no se pierde)', r.out + readLog(T));
    // 3) todo bien: Puente cambia de verdad (versión y SHA-256) y Vigia sube
    r = install(T, okPkg);
    check(r.code === 0 && state(T).current === '0.21.14' && sha(pe) === sha(PT202) && sha(pe) !== pHash && PNrx.test(ver(pe)) && !PNrx.test(pVer),
      'publicación buena: Puente pasa de ' + pVer + ' a ' + PN + ' (versión y SHA-256) y Vigia a la 0.21.14', r.out + readLog(T));
    check(readLog(T).includes('paquete 0.21.14 comprobado antes de cambiar Puente') && readLog(T).includes('ya estaba bajado y coincide'), 'el paquete se comprueba antes de cambiar Puente y no se baja dos veces', readLog(T));
    // 4) el Puente nuevo sigue confiando: rechaza otra clave, vuelve atrás y no deja bajar de versión
    const st1 = JSON.stringify(state(T));
    r = sh(PT202, ['--offline', P.otherKey, '--quiet', '--yes', '--repair'], { env: env(T.root, T.local) });
    check(r.code !== 0 && JSON.stringify(state(T)) === st1, 'el Puente ' + PN + ' rechaza un paquete firmado con una clave que no conoce', r.out);
    r = sh(PT202, ['--offline', P.v210, '--quiet', '--yes'], { env: env(T.root, T.local) });
    check(r.code !== 0 && JSON.stringify(state(T)) === st1, 'el Puente ' + PN + ' no deja volver a una versión más vieja con un manifiesto viejo', r.out);
    r = sh(PT202, ['--rollback', '--quiet', '--yes'], { env: env(T.root, T.local) });
    check(r.code === 0 && state(T).current === '0.21.13' && sha(pe) === sha(PT202), 'vuelta atrás con el Puente ' + PN + ': Vigia a la 0.21.13 y Puente se queda en ' + PN, r.out);
    check(fs.readFileSync(userData, 'utf8') === 'datos del usuario', 'los datos del usuario siguen intactos');
    // 5) corte de luz entre apartar el Puente y poner el nuevo: vuelve el que había
    const good2 = sha(pe);
    fs.renameSync(pe, path.join(T.root, 'Vigia-Setup.old.exe'));
    r = sh(PT202, ['--offline', okPkg, '--quiet', '--yes'], { env: env(T.root, T.local) });
    check(sha(pe) === good2 && !fs.existsSync(path.join(T.root, 'Vigia-Setup.old.exe')) && /se cortó al cambiarlo/.test(readLog(T)), 'si se cortó al cambiar Puente, el siguiente arranque devuelve el que estaba', r.out + readLog(T));
    // 6) Puente nuevo + versión que no arranca: Puente sí avanza (ya probado), Vigia se queda y la vuelta atrás funciona
    const U = newPc();
    install(U, P.v210); install(U, P.v211);
    r = install(U, pkgP('0.21.14', { broken: true, tag: 'p202-rota' }));
    const pu = path.join(U.root, 'Vigia-Setup.exe');
    check(r.code !== 0 && state(U).current === '0.21.13' && !fs.existsSync(path.join(U.root, 'versiones', '0.21.14')) && sha(pu) === sha(PT202),
      'Puente nuevo aprobado + Vigia que no arranca: queda la 0.21.13 entera con el Puente nuevo (no una mezcla)', r.out);
    r = sh(PT202, ['--rollback', '--quiet', '--yes'], { env: env(U.root, U.local) });
    check(r.code === 0 && state(U).current === '0.21.12', 'y desde ahí la vuelta atrás funciona', r.out);
    // 7) mismo número, otra compilación (candidata local): se pone la publicada; y con la publicada ya puesta no se repite
    check(sha(PT202B) !== sha(PT202), 'fixture: dos Puente ' + PN + ' con distinto SHA-256');
    const V = newPc();
    install(V, P.v210); install(V, P.v211);
    install(V, pkg('0.21.14', { tag: 'p202b-candidata', before: d => fs.copyFileSync(PT202B, path.join(d, 'Puente.exe')) }));
    const pv = path.join(V.root, 'Vigia-Setup.exe');
    check(sha(pv) === sha(PT202B), 'fixture: queda el Puente ' + PN + ' de la candidata', readLog(V));
    const pubPkg = pkgP('0.22.0', { tag: 'p202-publicada' });
    r = install(V, pubPkg);
    check(r.code === 0 && sha(pv) === sha(PT202) && state(V).current === '0.22.0' && /no es el publicado con ese número/.test(readLog(V)),
      'Puente ' + PN + ' de candidata se cambia por el publicado con el mismo número (antes se quedaba para siempre)', r.out + readLog(V));
    const logLen = readLog(V).length;
    r = install(V, pubPkg, ['--repair']);
    check(r.code === 0 && sha(pv) === sha(PT202) && !/no es el publicado con ese número/.test(readLog(V).slice(logLen)),
      'con el Puente publicado ya puesto no se vuelve a cambiar', r.out + readLog(V).slice(logLen));
  }

  console.log('--- versión que no arranca');
  r = install(A, P.broken212);
  check(r.code !== 0 && state(A).current === '0.21.13' && !fs.existsSync(path.join(A.root, 'versiones', '0.21.14')), 'si la versión nueva falla --install-check, se queda la que había y se borra la nueva', r.out);

  console.log('--- archivos cambiados en la instalación');
  const dll = path.join(A.root, 'versiones', '0.21.13', 'Vigia.dll');
  const good = sha(dll);
  fs.appendFileSync(dll, 'x');
  r = install(A, P.v211);
  check(r.code === 0 && sha(dll) === good && state(A).current === '0.21.13', 'una DLL cambiada se detecta y la versión se reinstala desde el paquete firmado', r.out);
  const planted = path.join(A.root, 'versiones', '0.21.13', 'version.dll');
  fs.writeFileSync(planted, 'MZ');
  r = install(A, P.v211);
  check(r.code === 0 && !fs.existsSync(planted), 'una DLL plantada de más se detecta y se quita al reinstalar', r.out);
  r = install(A, P.v211, ['--repair']);
  check(r.code === 0 && state(A).current === '0.21.13', '--repair reinstala la misma versión', r.out);

  console.log('--- reparar con un paquete que no arranca');
  const v211dir = path.join(A.root, 'versiones', '0.21.13');
  r = install(A, P.brokenSame, ['--repair']);
  check(r.code !== 0 && state(A).current === '0.21.13' && sha(dll) === good && !fs.existsSync(path.join(v211dir, 'romper.txt'))
        && !fs.existsSync(v211dir + '.apartada') && !fs.existsSync(path.join(A.root, 'diario.json')),
    'si la reparación no pasa la prueba, vuelve la carpeta que había (no se queda la que falló)', r.out);
  // corte de luz a mitad de una reparación: la buena apartada, la nueva sin probar en su sitio
  fs.cpSync(v211dir, v211dir + '.apartada', { recursive: true });
  fs.writeFileSync(path.join(v211dir, 'romper.txt'), 'x');
  fs.writeFileSync(path.join(A.root, 'diario.json'), JSON.stringify({ op: 'install', target: '0.21.13', from: '0.21.13', phase: 'verificando' }));
  r = install(A, P.v211);
  check(r.code === 0 && state(A).current === '0.21.13' && !fs.existsSync(path.join(v211dir, 'romper.txt')) && !fs.existsSync(v211dir + '.apartada') && sha(dll) === good,
    'tras un corte a mitad de reparar, Puente devuelve la carpeta apartada', r.out);

  console.log('--- un Puente a la vez');
  const holdLog = path.join(work, 'candado.txt');
  const hfd = fs.openSync(holdLog, 'w');
  const holder = spawn(PT, ['--lock-hold', '20'], { env: env(A.root, A.local), stdio: ['ignore', hfd, hfd], windowsHide: true });
  for (let i = 0; i < 100 && !fs.readFileSync(holdLog, 'utf8').includes('tengo el candado'); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  const held = fs.readFileSync(holdLog, 'utf8').includes('tengo el candado');
  const before2 = JSON.stringify(state(A));
  r = install(A, P.v211, ['--repair']);
  check(held && r.code !== 0 && /en otra ventana/.test(r.out + readLog(A)) && JSON.stringify(state(A)) === before2,
    'mientras otro instalador trabaja, un segundo no instala ni repara (candado)', r.out);
  r = puente(A, ['--rollback', '--quiet', '--yes']);
  check(r.code !== 0 && JSON.stringify(state(A)) === before2, 'ni vuelve atrás', r.out);
  holder.kill();
  for (let i = 0; i < 50 && holder.exitCode === null && holder.signalCode === null; i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  fs.closeSync(hfd);
  for (let i = 0; i < 30 && fs.existsSync(path.join(A.root, '.ocupado')); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  const ic2 = sh('icacls.exe', [path.join(A.root, '.ocupado')]).out;
  r = install(A, P.v211);
  check(r.code === 0 && state(A).current === '0.21.13', 'al soltarlo, el siguiente Puente sí entra', r.out + ic2);

  console.log('--- volver atrás');
  r = puente(A, ['--rollback', '--quiet', '--yes']);
  s = state(A);
  check(r.code === 0 && s.current === '0.21.12' && s.previous === '0.21.13', 'vuelve a la anterior (0.21.12) y guarda la 0.21.13', r.out);
  r = install(A, P.v211);
  check(r.code === 0 && state(A).current === '0.21.13', 'después puede volver a la 0.21.13 (no es más vieja que la más nueva vista)', r.out);
  r = puente(A, ['--rollback', '--quiet']);
  check(r.code === 0 && state(A).current === '0.21.13', 'sin --yes y sin ventana no vuelve atrás', r.out);
  const prevDll = path.join(A.root, 'versiones', '0.21.12', 'Vigia.dll');
  fs.appendFileSync(prevDll, 'x');
  r = puente(A, ['--rollback', '--quiet', '--yes']);
  check(r.code === 3 && state(A).current === '0.21.13', 'no vuelve a una versión anterior dañada', r.out);

  console.log('--- versión mínima segura');
  {
    const B = newPc();
    install(B, P.v211);
    r = install(B, P.brokenMin);
    check(r.code !== 0 && state(B).current === '0.21.13' && state(B).floor === '0.22.0',
      'la mínima segura de un manifiesto firmado se guarda aunque esa instalación falle', r.out);
    r = install(B, P.v211, ['--repair']);
    check(r.code !== 0 && state(B).current === '0.21.13', 'y después ya no se reinstala una versión por debajo de ella', r.out);
  }
  r = install(A, P.v220min);
  s = state(A);
  check(r.code === 0 && s.current === '0.22.0' && s.floor === '0.22.0', 'la 0.22.0 sube la mínima segura a 0.22.0', r.out);
  r = puente(A, ['--rollback', '--quiet', '--yes']);
  check(r.code === 2 && state(A).current === '0.22.0', 'no deja volver por debajo de la mínima segura', r.out);
  // el piso lo guarda estado.json, que un usuario normal no puede editar (comprobado arriba)

  console.log('--- cortes a mitad');
  fs.mkdirSync(path.join(A.root, 'versiones', '0.22.1.preparando'), { recursive: true });
  fs.writeFileSync(path.join(A.root, 'versiones', '0.22.1.preparando', 'Vigia.exe'), 'a medias');
  fs.writeFileSync(path.join(A.root, 'diario.json'), JSON.stringify({ op: 'install', target: '0.22.1', from: '0.22.0', phase: 'preparando' }));
  r = install(A, P.v220min);
  check(r.code === 0 && state(A).current === '0.22.0' && !fs.existsSync(path.join(A.root, 'versiones', '0.22.1.preparando')) && !fs.existsSync(path.join(A.root, 'diario.json')),
    'un corte mientras se preparaba: se limpia lo a medias y sigue la versión que había', r.out);
  // corte justo al activar, con la versión nueva rota: vuelve a la anterior solo si no está por debajo del piso
  const B = newPc();
  install(B, P.v210); install(B, P.v211);
  fs.appendFileSync(path.join(B.root, 'versiones', '0.21.13', 'Vigia.dll'), 'x');
  fs.writeFileSync(path.join(B.root, 'diario.json'), JSON.stringify({ op: 'install', target: '0.21.13', from: '0.21.12', phase: 'activando' }));
  r = puente(B, ['--rollback', '--quiet']);   // cualquier comando con permisos revisa el diario primero
  s = state(B);
  check(s.current === '0.21.12' && !fs.existsSync(path.join(B.root, 'diario.json')), 'un corte al activar con la versión nueva dañada: vuelve a la que funcionaba', r.out + JSON.stringify(s));

  console.log('--- carpeta de instalación sospechosa');
  const C = newPc();
  fs.mkdirSync(C.root); fs.writeFileSync(path.join(C.root, 'algo.txt'), 'de otro');
  r = install(C, P.v210);
  check(r.code !== 0 && fs.existsSync(path.join(C.root, 'algo.txt')) && !fs.existsSync(path.join(C.root, 'versiones')), 'no se instala encima de una carpeta que no es de Puente (y no se toca)', r.out);
  // Quitar Vigia con Puente 2.0.9 o antes dejaba Puente.exe y el candado esperando al reinicio, ya sin estado.json.
  // Instalar antes de reiniciar paraba con «ya hay una carpeta … que no es de Puente» (le pasó a un usuario), y el
  // reinicio se habría llevado el Puente nuevo. Ahora esos restos se reconocen y se cancela su borrado pendiente.
  {
    const Q = newPc();
    fs.mkdirSync(Q.root); fs.copyFileSync(PT, path.join(Q.root, 'Puente.exe')); fs.writeFileSync(path.join(Q.root, '.ocupado'), '');
    const pend = a => sh(PT, ['--test-pending', ...a], { env: env(Q.root, Q.local) });
    pend([path.join(Q.root, 'Puente.exe')]); pend([Q.root]);
    pend(['C:\\otro-programa\\x.txt']); pend(['C:\\otro-programa\\a.txt', '\\??\\C:\\otro-programa\\b.txt']);
    r = install(Q, P.v210);
    check(r.code === 0 && state(Q).current === '0.21.12', 'instala encima de lo que dejaba un quitar viejo (Puente.exe esperando al reinicio)', r.out);
    const left = pend([]).out;
    check(!left.toLowerCase().includes(Q.root.toLowerCase()) && left.includes('[\\??\\C:\\otro-programa\\x.txt]') &&
      left.includes('[\\??\\C:\\otro-programa\\a.txt]') && left.includes('[\\??\\C:\\otro-programa\\b.txt]'),
      'cancela solo los borrados de reinicio de su carpeta (los de otros programas se quedan)', left);
    const N = newPc();
    fs.mkdirSync(N.root); fs.writeFileSync(path.join(N.root, 'Puente.exe'), 'no es Puente');
    r = install(N, P.v210);
    check(r.code !== 0 && fs.readFileSync(path.join(N.root, 'Puente.exe'), 'utf8') === 'no es Puente' && !fs.existsSync(path.join(N.root, 'versiones')),
      'un Puente.exe que no es de Vigia no cuenta como resto: no se instala ni se toca', r.out);
    // Quitar Vigia con un archivo en uso dejaba ese archivo para el reinicio, pero no sus carpetas: tras reiniciar
    // quedaba Archivos de programa\Vigia\versiones\<v>\… vacía y volver a instalar paraba con «no es de Puente»
    // (le pasó a un usuario). Esas carpetas vacías son restos nuestros: se quitan y se instala.
    const E = newPc();
    fs.mkdirSync(path.join(E.root, 'versiones', '0.21.15', 'wwwroot', 'i18n'), { recursive: true });
    r = install(E, P.v210);
    check(r.code === 0 && state(E).current === '0.21.12' && !fs.existsSync(path.join(E.root, 'versiones', '0.21.15')),
      'instala encima de las carpetas vacías que dejaba un quitar con un archivo en uso (y las quita)', r.out);
    // antes de reiniciar: los archivos siguen, pero todos esperan el borrado de Windows. También son restos, y sus
    // borrados se cancelan (si no, el reinicio se llevaría lo recién instalado)
    const S = newPc();
    const sv = path.join(S.root, 'versiones', '0.21.12'), sf = path.join(sv, 'Vigia.dll');
    fs.mkdirSync(sv, { recursive: true }); fs.writeFileSync(sf, 'vieja');
    const pendS = a => sh(PT, ['--test-pending', ...a], { env: env(S.root, S.local) });
    pendS([sf]); pendS([sv]); pendS([path.join(S.root, 'versiones')]); pendS([S.root]);
    r = install(S, P.v210);
    check(r.code === 0 && state(S).current === '0.21.12' && fs.readFileSync(sf, 'utf8') !== 'vieja' && !pendS([]).out.toLowerCase().includes(S.root.toLowerCase()),
      'instala encima de restos que esperan al reinicio y cancela sus borrados', r.out + pendS([]).out);
    // un archivo en versiones que nadie mandó borrar no es resto nuestro: no se instala ni se toca
    const U = newPc();
    const uf = path.join(U.root, 'versiones', '0.21.15', 'mio.txt');
    fs.mkdirSync(path.dirname(uf), { recursive: true }); fs.writeFileSync(uf, 'mío');
    r = install(U, P.v210);
    check(r.code !== 0 && fs.readFileSync(uf, 'utf8') === 'mío' && !fs.existsSync(path.join(U.root, 'estado.json')),
      'un archivo en versiones que nadie mandó borrar no cuenta como resto: no se instala ni se toca', r.out);
    // una carpeta con otro nombre (no es de Vigia) tampoco
    const O = newPc();
    fs.mkdirSync(path.join(O.root, 'otra-cosa'), { recursive: true });
    r = install(O, P.v210);
    check(r.code !== 0 && fs.existsSync(path.join(O.root, 'otra-cosa')) && !fs.existsSync(path.join(O.root, 'versiones')),
      'una carpeta vacía con otro nombre no cuenta como resto: no se toca', r.out);
  }
  const D = newPc();
  const elsewhere = testDir();
  fs.writeFileSync(path.join(elsewhere, 'canario.txt'), 'no tocar');
  fs.symlinkSync(elsewhere, D.root, 'junction');
  r = install(D, P.v210);
  check(r.code !== 0 && fs.existsSync(path.join(elsewhere, 'canario.txt')) && !fs.existsSync(path.join(elsewhere, 'versiones')), 'no se instala si la carpeta es un junction', r.out);
  fs.rmdirSync(D.root);

  // ---------------------------------------------------------------- migración desde %LOCALAPPDATA%\Programs
  console.log('--- migración desde la instalación vieja');
  function legacyPc(o = {}) {
    const t = newPc();
    const progs = path.join(t.local, 'Programs');
    fs.cpSync(fakes['0.20.17'], path.join(progs, 'Vigia'), { recursive: true });
    fs.mkdirSync(path.join(progs, 'Vigia-Puente'), { recursive: true });
    fs.writeFileSync(path.join(progs, 'Vigia-Puente', 'Puente.exe'), 'puente viejo');
    fs.mkdirSync(path.join(progs, 'Vigia.anterior'), { recursive: true });
    fs.writeFileSync(path.join(progs, 'Vigia.anterior', 'Vigia.exe'), 'vieja');
    const data = path.join(t.local, 'Vigia');
    fs.mkdirSync(path.join(data, 'copias'), { recursive: true });
    fs.writeFileSync(path.join(data, 'settings.json'), '{"lang":"es","tema":"oscuro"}');
    fs.writeFileSync(path.join(data, 'copias', '2026-10-01.json'), '{"items":[]}');
    fs.writeFileSync(path.join(data, 'apps-history.json'), '[]');
    fs.mkdirSync(path.join(t.local, '_accesos-viejos'), { recursive: true });
    fs.writeFileSync(path.join(t.local, '_accesos-viejos', 'Vigia.lnk'), 'x');
    const legacyExe = path.join(progs, 'Vigia', 'Vigia.exe');
    const taskExe = o.foreignTask ? 'C:\\Tools\\otro.exe' : legacyExe;
    fs.writeFileSync(path.join(t.local, '_tarea-vieja.xml'),
      `<?xml version="1.0"?><Task><Settings><Enabled>true</Enabled></Settings><Principals><Principal><RunLevel>HighestAvailable</RunLevel></Principal></Principals><Actions><Exec><Command>"${taskExe}"</Command><Arguments>--tray</Arguments></Exec></Actions></Task>`);
    if (o.run) reg(['add', regBase(t) + '\\Run', '/v', 'Vigia', '/t', 'REG_SZ', '/d', `"${legacyExe}" --tray`, '/f']);
    reg(['add', regBase(t) + '\\Run', '/v', 'OtroPrograma', '/t', 'REG_SZ', '/d', '"C:\\Tools\\otro.exe"', '/f']);
    return { t, data, progs };
  }
  const dataHashes = d => Object.fromEntries(['settings.json', 'copias\\2026-10-01.json', 'apps-history.json'].map(f => [f, sha(path.join(d, f))]));

  const L = legacyPc();
  const h0 = dataHashes(L.data);
  r = install(L.t, P.v210);
  s = state(L.t);
  check(r.code === 0 && s.current === '0.21.12' && s.legacy === '0.20.17', 'detecta la 0.20.17 vieja y migra a Archivos de programa', r.out);
  check(JSON.stringify(dataHashes(L.data)) === JSON.stringify(h0), 'ajustes, copias e historial del usuario quedan intactos');
  check(!fs.existsSync(path.join(L.progs, 'Vigia')) && !fs.existsSync(path.join(L.progs, 'Vigia-Puente')) && !fs.existsSync(path.join(L.progs, 'Vigia.anterior')),
    'la instalación vieja (y su Puente) se retira solo después de verificar la nueva');
  check(!fs.existsSync(path.join(L.t.local, '_tarea-vieja.xml')), 'la tarea de inicio vieja (elevada) de Vigia se quita');
  check(runValue(L.t) === `"${vexe(L.t, '0.21.12')}" --tray`, 'el inicio con Windows sigue activo, ahora en Run de tu usuario y sin permisos', runValue(L.t));
  check(/otro\.exe/.test(reg(['query', regBase(L.t) + '\\Run', '/v', 'OtroPrograma']).out), 'la entrada de inicio de otro programa no se toca');
  check(!fs.existsSync(path.join(L.t.local, '_accesos-viejos', 'Vigia.lnk')), 'los accesos viejos se quitan');
  r = install(L.t, P.v211);
  check(r.code === 0 && runValue(L.t) === `"${vexe(L.t, '0.21.13')}" --tray`, 'al actualizar, el inicio con Windows apunta a la versión nueva', r.out);

  const L2 = legacyPc({ run: true, foreignTask: true });
  r = install(L2.t, P.v210);
  check(r.code === 0 && fs.existsSync(path.join(L2.t.local, '_tarea-vieja.xml')), 'una tarea con ese nombre pero de otro programa no se borra', r.out);
  check(runValue(L2.t) === `"${vexe(L2.t, '0.21.12')}" --tray`, 'una entrada Run vieja de Vigia se pasa a la versión nueva');

  const L3 = legacyPc();
  const before3 = dataHashes(L3.data);
  r = install(L3.t, P.broken212);
  check(r.code !== 0 && fs.existsSync(path.join(L3.progs, 'Vigia', 'Vigia.exe')) && fs.existsSync(path.join(L3.t.local, '_tarea-vieja.xml')) && JSON.stringify(dataHashes(L3.data)) === JSON.stringify(before3),
    'si la versión nueva falla, la instalación vieja sigue entera y funcionando (no se retira nada)', r.out);

  const L4 = legacyPc();
  const target = testDir();
  fs.writeFileSync(path.join(target, 'canario.txt'), 'no tocar');
  fs.rmSync(path.join(L4.progs, 'Vigia'), { recursive: true });
  fs.cpSync(fakes['0.20.17'], target, { recursive: true });
  fs.symlinkSync(target, path.join(L4.progs, 'Vigia'), 'junction');
  r = install(L4.t, P.v210);
  check(fs.existsSync(path.join(target, 'canario.txt')), 'si la carpeta vieja es un junction, no se borra lo que hay detrás', r.out);
  try { fs.rmdirSync(path.join(L4.progs, 'Vigia')); } catch { }

  // ---------------------------------------------------------------- clave de firma
  console.log('--- clave de firma');
  const kenv = { env: { ...process.env, PUENTE_TEST_PUBKEY: pub } };
  r = sh(PT, ['--key-check', keyA]);
  check(r.code === 0, '--genkey crea la clave con permisos propios: solo tu cuenta (no hereda los de la carpeta)', r.out);
  const keyOpen = path.join(work, 'claves', 'abierta.pem');
  fs.copyFileSync(keyA, keyOpen);
  sh(path.join(process.env.SystemRoot, 'System32', 'icacls.exe'), [keyOpen, '/grant', '*S-1-5-32-545:R']);   // Usuarios: leer
  r = sh(PT, ['--key-check', keyOpen]);
  check(r.code === 3 && /otras cuentas/.test(r.out), 'una clave que otro grupo puede leer sale como NO protegida', r.out);
  const sigProbe = path.join(work, 'probar-firma.txt'); fs.writeFileSync(sigProbe, 'x');
  r = sh(PT, ['--sign', sigProbe, keyOpen]);
  check(r.code === 3 && !fs.existsSync(sigProbe + '.sig'), 'no se firma con una clave que otro grupo puede leer', r.out);
  r = sh(PT, ['--sign', sigProbe, keyA]);
  check(r.code === 0 && fs.existsSync(sigProbe + '.sig'), 'con la clave protegida sí se firma', r.out);

  function relDir(tag) {
    const d = path.join(work, 'rel-' + tag); fs.mkdirSync(d);
    fs.copyFileSync(path.join(P.v210, 'Vigia-0.21.12-win-x64.zip'), path.join(d, 'Vigia-0.21.12-win-x64.zip'));
    fs.copyFileSync(PT, path.join(d, 'Puente.exe')); fs.copyFileSync(PT, path.join(d, 'Vigia-Setup.exe'));
    const m = sh(PT, ['--manifest', d, '0.21.12'], kenv);
    if (m.code !== 0) throw new Error('--manifest: ' + m.out);
    return d;
  }
  const sigs = d => fs.readdirSync(d).filter(f => f.endsWith('.sig'));
  let rd = relDir('bien');
  r = sh(PT, ['--sign-release', rd, keyA], kenv);
  check(r.code === 0 && sigs(rd).length === 4 && sh(PT, ['--verify-manifest', path.join(rd, 'vigia-manifest.json')], kenv).code === 0,
    '--sign-release firma las cuatro piezas y comprueba el manifiesto', r.out);
  r = sh(PT, ['--sign-release', rd, keyA], kenv);
  check(r.code === 1 && /no se pisan/.test(r.out), '--sign-release no pisa firmas que ya existen', r.out);
  rd = relDir('otra');
  r = sh(PT, ['--sign-release', rd, keyB], kenv);
  check(r.code === 1 && sigs(rd).length === 0, 'con una clave que no es la de Vigia no deja firmas a medias', r.out);
  rd = relDir('abierta');
  r = sh(PT, ['--sign-release', rd, keyOpen], kenv);
  check(r.code === 3 && sigs(rd).length === 0, '--sign-release no usa una clave que otro grupo puede leer', r.out);
  rd = relDir('setup');
  fs.appendFileSync(path.join(rd, 'Vigia-Setup.exe'), 'x');
  r = sh(PT, ['--sign-release', rd, keyA], kenv);
  check(r.code === 1 && sigs(rd).length === 0, 'si Vigia-Setup.exe no es el mismo Puente, no se firma', r.out);
  rd = relDir('zip');
  fs.appendFileSync(path.join(rd, 'Vigia-0.21.12-win-x64.zip'), 'x');   // el paquete cambió después del manifiesto
  r = sh(PT, ['--sign-release', rd, keyA], kenv);
  check(r.code === 1 && sigs(rd).length === 0, 'si el paquete cambió después del manifiesto, se quitan las firmas', r.out);

  // ---------------------------------------------------------------- quitar
  console.log('--- desinstalar');
  r = puente(L.t, ['--uninstall', '--quiet']);
  check(r.code === 0 && fs.existsSync(path.join(L.t.root, 'versiones')), 'sin --yes y sin ventana no quita nada', r.out);
  r = puente(L.t, ['--uninstall', '--quiet', '--yes']);
  const left = fs.existsSync(L.t.root) ? fs.readdirSync(L.t.root).filter(f => f !== '_registros') : [];
  check(r.code === 0 && left.length === 0, 'quita la instalación entera', r.out + ' quedan: ' + left.join(', '));
  check(runValue(L.t) === null && !/UninstallString/.test(reg(['query', regBase(L.t) + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vigia']).out),
    'quita el inicio con Windows y la entrada de Apps');
  check(JSON.stringify(dataHashes(L.data)) === JSON.stringify(h0), 'tus datos (%LOCALAPPDATA%\\Vigia) se quedan al desinstalar');
  console.log('--- antivirus (simulado en momentos fijos; PUENTE_TEST_EICAR=1 prueba además con el antivirus de verdad)');
  {
    // cada caso es un PC nuevo que instala la 0.21.12; el «antivirus» lo hace Puente de pruebas (PUENTE_TEST_AV) o el Vigia de mentira
    const avInstall = (t, dir, extra) => sh(PT, ['--offline', dir, '--quiet', '--yes'], { env: { ...env(t.root, t.local), ...extra } });
    const noVersion = t => !fs.existsSync(path.join(t.root, 'versiones', '0.21.12')) && !fs.existsSync(path.join(t.root, 'versiones', '0.21.12.preparando'));
    let t = newPc();
    r = avInstall(t, P.v210, { PUENTE_TEST_AV: 'extraido:quitar:Vigia.dll' });
    check(r.code !== 0 && noVersion(t) && /antivirus quitó o bloqueó Vigia\.dll/.test(r.out) && !state(t).current,
      'el antivirus quita una DLL al descomprimir: se dice cuál y no queda nada a medias', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { PUENTE_TEST_AV: 'extraido:vaciar:Vigia.dll' });
    check(r.code !== 0 && noVersion(t) && /antivirus quitó o bloqueó Vigia\.dll/.test(r.out), 'el antivirus deja una DLL vacía al descomprimir: lo mismo', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { PUENTE_TEST_AV: 'movido:quitar:Vigia.dll' });
    check(r.code !== 0 && noVersion(t) && /antivirus quitó Vigia\.dll de Vigia justo después/.test(r.out) && !state(t).current,
      'el antivirus la quita ya instalada, antes de abrirla: se dice y se borra la versión a medias', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { PUENTE_TEST_AV: 'movido:bloquear:Vigia.exe' });
    check(r.code !== 0 && noVersion(t) && /no dejó abrir Vigia\.exe \(acceso denegado\)/.test(r.out),
      'el antivirus no deja abrir Vigia.exe: se dice (antes era «Algo falló»)', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { PUENTE_TEST_AV: 'extraido:abrir:Vigia.dll:15000' });
    check(r.code === 0 && state(t).current === '0.21.12' && /en uso/.test(readLog(t)),
      'el antivirus tiene abierta una DLL 15 s al descomprimir: se espera y se instala', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { FAKE_VIGIA_FAIL_ONCE: path.join(t.local, 'cortada.txt') });
    check(r.code === 0 && state(t).current === '0.21.12' && /se reintenta/.test(readLog(t)),
      'el antivirus corta la primera vez que abre Vigia: se reintenta y se instala', r.out + readLog(t));
    t = newPc();
    r = avInstall(t, P.v210, { FAKE_VIGIA_SLEEP_MS: '4000', PUENTE_TEST_HEALTH_MS: '1000' });
    check(r.code !== 0 && noVersion(t) && /antivirus revisándola/.test(r.out), 'Vigia tarda demasiado en abrir la primera vez: se dice que suele ser el antivirus', r.out + readLog(t));
    // actualizar: si el antivirus rompe la nueva, se queda la que había, entera
    t = newPc();
    install(t, P.v210);
    const h0 = sha(path.join(t.root, 'versiones', '0.21.12', 'Vigia.dll'));
    r = avInstall(t, P.v211, { PUENTE_TEST_AV: 'movido:quitar:Vigia.dll' });
    check(r.code !== 0 && state(t).current === '0.21.12' && sha(path.join(t.root, 'versiones', '0.21.12', 'Vigia.dll')) === h0
      && !fs.existsSync(path.join(t.root, 'versiones', '0.21.13')) && /antivirus quitó Vigia\.dll/.test(r.out),
      'al actualizar, si el antivirus rompe la nueva, sigue la que tenías intacta', r.out + readLog(t));

    if (process.env.PUENTE_TEST_EICAR === '1') {
      // el antivirus del PC de verdad: un paquete firmado que trae el archivo de prueba EICAR (inofensivo; todos los antivirus lo detectan)
      const eicar = Buffer.from('WDVPIVAlQEFQWzRcUFpYNTQoUF4pN0NDKTd9JEVJQ0FSLVNU' + 'QU5EQVJELUFOVElWSVJVUy1URVNULUZJTEUhJEgrSCo=', 'base64').toString('latin1');
      let note = '';
      let dir = null;
      try {
        dir = pkg('0.21.12', {
          tag: 'eicar', before: d => {
            const zip = path.join(d, 'Vigia-0.21.12-win-x64.zip');
            const ps = `Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::Open('${zip}','Update'); ` +
              `$w=New-Object IO.StreamWriter(($z.CreateEntry('Sensores.Extra.dll')).Open(),[Text.Encoding]::GetEncoding(28591)); $w.Write($env:EICAR_TXT); $w.Dispose(); $z.Dispose()`;
            const a = sh('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { env: { ...process.env, EICAR_TXT: eicar } });
            if (a.code !== 0) throw new Error('no se pudo añadir EICAR: ' + a.out);
          },
        });
      } catch (e) { note = 'el antivirus no dejó ni preparar el paquete: ' + String(e.message).split('\n')[0]; }
      const zipLeft = dir && fs.existsSync(path.join(dir, 'Vigia-0.21.12-win-x64.zip'));
      console.log('     EICAR: paquete ' + (zipLeft ? 'preparado' : 'quitado por el antivirus') + (note ? ' (' + note + ')' : ''));
      if (zipLeft) {
        t = newPc();
        r = avInstall(t, dir, {});
        console.log('     EICAR: Puente salió con ' + r.code + ': ' + r.out.trim().split('\n').pop());
        check(r.code !== 0 && noVersion(t) && !state(t).current && /antivirus quitó o bloqueó Sensores\.Extra\.dll/.test(r.out),
          'antivirus de verdad (EICAR en el paquete): no se instala a medias y se dice que fue el antivirus', r.out + readLog(t));
      }
    }
  }
} finally {
  for (const d of made) {
    try { reg(['delete', 'HKCU\\Software\\Vigia-test\\' + path.basename(d), '/f']); } catch { }
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { }
  }
  try { const r = reg(['query', 'HKCU\\Software\\Vigia-test']); if (r.code === 0 && !/\\Vigia-test\\/.test(r.out)) reg(['delete', 'HKCU\\Software\\Vigia-test', '/f']); } catch { }
  try { fs.rmSync(work, { recursive: true, force: true }); } catch { }
}
console.log(`\ninstaller-test: ${ok} OK, ${fail} FAIL`);
if (fail) console.log('fallaron:\n  ' + fails.join('\n  '));
process.exit(fail ? 1 : 0);
