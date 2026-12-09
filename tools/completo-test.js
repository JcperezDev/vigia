// Pruebas del instalador completo (app/Completo), sin admin y sin tocar Program Files:
//  1. con la publicación real (out/<versión>/Vigia-Setup-Completo.exe): --extraer saca las 6 piezas idénticas.
//  2. con un paquete de prueba (Vigia de mentira + Puente de pruebas + clave de prueba): instala de verdad en una
//     carpeta de prueba (PUENTE_TEST_ROOT), sin red, y borra su carpeta temporal.
//  3. paquete al que le falta una pieza -> 20; Puente cambiado tras firmar -> 22, y no instala nada.
//   node tools/completo-test.js 0.21.17
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const repo = path.resolve(__dirname, '..');
const VER = process.argv[2] || '0.21.17';
const DOTNET = process.env.DOTNET || path.join(os.homedir(), '.dotnet', 'dotnet.exe');
const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const work = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'completo-test-'));
let ok = 0, fail = 0;
function check(c, what) { if (c) { ok++; console.log('OK   ' + what); } else { fail++; console.log('FAIL ' + what); } }
function sh(exe, args, o = {}) {
  const r = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 600000, ...o });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') + (r.error ? String(r.error) : '') };
}
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();
const tempLeft = () => fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('Vigia-Completo-'));

// 1. publicación real
const real = path.join(repo, 'out', VER, 'Vigia-Setup-Completo.exe');
const pieces = [`Vigia-${VER}-win-x64.zip`, `Vigia-${VER}-win-x64.zip.sig`, 'vigia-manifest.json', 'vigia-manifest.json.sig', 'Puente.exe', 'Puente.exe.sig'];
if (fs.existsSync(real)) {
  const ex = path.join(work, 'extraido');
  const r = sh(real, ['--extraer', ex]);
  check(r.code === 0, `--extraer de la ${VER} real termina bien (${r.code})`);
  check(pieces.every(n => fs.existsSync(path.join(ex, n)) && sha(path.join(ex, n)) === sha(path.join(repo, 'out', VER, n))),
    'las 6 piezas de dentro son idénticas a las publicadas');
  check(fs.readdirSync(ex).length === 6, 'no trae nada más');
} else check(false, 'falta ' + real + ' (bash tools/completo.sh ' + VER + ')');

// 2. paquete de prueba
const PT = path.join(work, 'puente', 'Installer-test.exe');
let b = sh(DOTNET, ['publish', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64', '-p:PuenteTest=true',
  '-o', path.dirname(PT), '-v:q', '-nologo', '-nodeReuse:false']);
if (b.code !== 0 || !fs.existsSync(PT)) { console.error('no compiló el Puente de pruebas\n' + b.out); process.exit(2); }
const key = path.join(work, 'clave.pem');
const pub = sh(PT, ['--genkey', key]).out.trim().split(/\r?\n/).pop();
const fake = path.join(work, 'fake');
fs.cpSync(path.join(repo, 'tools', 'installer-test', 'fake-vigia'), path.join(work, 'fake-src'), { recursive: true });
b = sh(DOTNET, ['build', path.join(work, 'fake-src', 'FakeVigia.csproj'), '-c', 'Release', '-p:Version=0.21.14', '-o', fake, '-v:q', '-nologo', '-nodeReuse:false']);
if (b.code !== 0) { console.error('no compiló el Vigia de prueba\n' + b.out); process.exit(2); }
fs.rmSync(path.join(fake, 'Vigia.pdb'), { force: true });

function payload(name, tweak) {
  const d = path.join(work, 'pay-' + name);
  fs.mkdirSync(d, { recursive: true });
  const zip = path.join(d, 'Vigia-0.21.14-win-x64.zip');
  let t = sh(TAR, ['-a', '-c', '-f', zip, '-C', fake, ...fs.readdirSync(fake)]);
  if (t.code !== 0) throw new Error('tar ' + t.out);
  fs.copyFileSync(PT, path.join(d, 'Puente.exe'));
  t = sh(PT, ['--manifest', d, '0.21.14']); if (t.code !== 0) throw new Error('--manifest ' + t.out);
  for (const f of [zip, path.join(d, 'Puente.exe'), path.join(d, 'vigia-manifest.json')]) {
    t = sh(PT, ['--sign', f, key]); if (t.code !== 0) throw new Error('--sign ' + t.out);
  }
  if (tweak) tweak(d);
  const o = path.join(work, 'build-' + name);
  t = sh(DOTNET, ['publish', path.join(repo, 'app', 'Completo', 'Completo.csproj'), '-c', 'Release', '-o', o, '-v:q', '-nologo', '-nodeReuse:false',
    '-p:Payload=' + d]);
  if (t.code !== 0) throw new Error('publish ' + t.out);
  return path.join(o, 'Vigia-Setup-Completo.exe');
}
// Puente de pruebas solo acepta carpetas %TEMP%\vigia-test-xxxxxxxx (Layout.TestDir); la raíz se crea al instalar.
const made = [];
const tdir = () => { const d = path.join(os.tmpdir(), 'vigia-test-' + crypto.randomBytes(4).toString('hex')); fs.mkdirSync(d); made.push(d); return d; };
const pc = () => { const root = tdir(); fs.rmdirSync(root); return { root, local: tdir() }; };
const isAdmin = /True/.test(spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.SecurityIdentifier]'S-1-5-32-544')"], { encoding: 'utf8', windowsHide: true }).stdout || '');
const env = t => ({ ...process.env, PUENTE_TEST_ROOT: t.root, PUENTE_TEST_LOCAL: t.local, PUENTE_TEST_PUBKEY: pub });
const state = t => { try { return JSON.parse(fs.readFileSync(path.join(t.root, 'estado.json'), 'utf8')); } catch { return {}; } };

const before = tempLeft();
let r;
if (isAdmin) {   // instalar de verdad (en %TEMP%) necesita admin, como installer-test.js: pone de dueño a Administradores
const good = payload('bien');
const A = pc();
r = sh(good, ['--quiet', '--yes'], { env: env(A) });
const st = state(A);
if (r.code !== 0) {
  console.log('--- salida:\n' + r.out);
  const ctl = pc(); const c = sh(PT, ['--offline', path.join(work, 'pay-bien'), '--quiet', '--yes'], { env: env(ctl) });
  console.log('--- control: Puente de pruebas directo con --offline: rc ' + c.code + '\n' + c.out);
  for (const d of [A.local, path.dirname(A.root), ctl.local]) try { for (const f of fs.readdirSync(d, { recursive: true })) console.log('  ' + d + ' :: ' + f); } catch { }
}
check(r.code === 0, `instala sin internet desde el instalador completo (rc ${r.code})`);
check(JSON.stringify(st).includes('0.21.14') && fs.existsSync(path.join(A.root, 'versiones')), 'queda la versión 0.21.14 en la carpeta de prueba');
check(tempLeft().filter(n => !before.includes(n)).length === 0, 'no deja su carpeta temporal');
} else console.log('---- (sin admin: la instalación de verdad en %TEMP% se prueba solo en consola de administrador)');

const miss = payload('falta', d => fs.rmSync(path.join(d, 'Puente.exe.sig')));
const B = pc();
r = sh(miss, ['--quiet', '--yes'], { env: env(B) });
check(r.code === 20 && !fs.existsSync(B.root), `paquete incompleto: 20 y no instala (rc ${r.code})`);

const swapped = payload('cambiado', d => fs.appendFileSync(path.join(d, 'Puente.exe'), Buffer.from('x')));
const C = pc();
r = sh(swapped, ['--quiet', '--yes'], { env: env(C) });
check(r.code === 22 && !fs.existsSync(C.root), `Puente cambiado después de firmar: 22 y no instala (rc ${r.code})`);
check(tempLeft().filter(n => !before.includes(n)).length === 0, 'tampoco deja carpeta temporal al rechazar');

console.log(`\n${ok} OK, ${fail} FAIL`);
if (!fail) for (const d of [work, ...made]) fs.rmSync(d, { recursive: true, force: true }); else console.log('restos en ' + work);
process.exit(fail ? 1 : 0);
