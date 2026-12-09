// Prueba que al quitar Vigia desde el Puente de dentro de la carpeta (lo que lanza «Aplicaciones» de Windows) no queda
// la carpeta en Archivos de programa esperando al reinicio. Sin admin ni UAC: usa la compilación de pruebas
// (-p:PuenteTest=true) en un solo .exe, que solo trabaja en %TEMP%\vigia-test-xxxxxxxx y en HKCU\Software\Vigia-test.
//
//   node tools/installer-uninstall-test.js
//
// Falla si se vuelve a dejar Puente.exe para el reinicio en vez de quitarlo con la copia temporal.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const repo = path.resolve(__dirname, '..');
const TEMP = fs.realpathSync.native(process.env.TEMP);
const DOTNET = path.join(process.env.DOTNET_ROOT || path.join(process.env.USERPROFILE, '.dotnet'), 'dotnet.exe');
const rnd = () => crypto.randomBytes(4).toString('hex');
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

let ok = 0, fail = 0;
function check(cond, what, extra) {
  if (cond) { ok++; console.log('OK   ' + what); }
  else { fail++; console.log('FAIL ' + what + (extra ? '\n       ' + String(extra).trim().split('\n').slice(-6).join('\n       ') : '')); }
}

const work = path.join(TEMP, 'vigia-ptquitar-' + rnd());
const pub = path.join(work, 'pub');
const b = spawnSync(DOTNET, ['publish', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64', '-p:PuenteTest=true',
  '-p:PublishTrimmed=false', '-o', pub, '-v:q', '-nologo', '-nodeReuse:false'], { encoding: 'utf8', windowsHide: true });
const single = path.join(pub, 'Installer-test.exe');
if (b.status !== 0 || !fs.existsSync(single)) { console.error('no compiló el Puente de pruebas en un solo .exe\n' + (b.stdout || '') + (b.stderr || '')); process.exit(2); }

const before = new Set(fs.readdirSync(TEMP).filter(f => /^vigia-test-[0-9a-f]{8}$/.test(f)));
const root = path.join(TEMP, 'vigia-test-' + rnd());
const local = path.join(TEMP, 'vigia-test-' + rnd());
const vecina = path.join(TEMP, 'vigia-test-' + rnd());   // otra carpeta de pruebas: no se toca
const extra = [];
try {
  for (const d of [path.join(root, 'versiones', '0.21.14'), local, vecina]) fs.mkdirSync(d, { recursive: true });
  fs.copyFileSync(single, path.join(root, 'Puente.exe'));
  fs.writeFileSync(path.join(root, 'versiones', '0.21.14', 'Vigia.exe'), 'vigia de mentira');
  fs.writeFileSync(path.join(root, 'estado.json'), '{}');
  fs.writeFileSync(path.join(vecina, 'dato.txt'), 'no se toca');
  fs.writeFileSync(path.join(local, 'ajustes.json'), '{}');

  const env = { ...process.env, PUENTE_TEST_ROOT: root, PUENTE_TEST_LOCAL: local };
  const r = spawnSync(path.join(root, 'Puente.exe'), ['--uninstall', '--quiet', '--yes'], { encoding: 'utf8', windowsHide: true, env, timeout: 120000 });
  check(r.status === 0, 'el Puente de dentro de la carpeta quita Vigia', (r.stdout || '') + (r.stderr || '') + ' rc=' + r.status);
  let gone = false;
  for (let i = 0; i < 60 && !gone; i++) { gone = !fs.existsSync(root); if (!gone) sleep(500); }
  const left = fs.existsSync(root) ? fs.readdirSync(root) : [];
  check(gone, 'no queda la carpeta de Archivos de programa (sin esperar al reinicio)', 'quedan: ' + left.join(', '));
  const helpers = fs.readdirSync(TEMP).filter(f => /^vigia-test-[0-9a-f]{8}$/.test(f) && !before.has(f) && ![root, local, vecina].includes(path.join(TEMP, f)));
  check(helpers.length === 1 && fs.existsSync(path.join(TEMP, helpers[0], 'Vigia-Setup.exe')), 'lo último lo quitó una copia de Puente fuera de la carpeta', helpers.join(', '));
  check(fs.readFileSync(path.join(vecina, 'dato.txt'), 'utf8') === 'no se toca', 'no toca otras carpetas');
  check(fs.existsSync(path.join(local, 'ajustes.json')), 'tus datos (%LOCALAPPDATA%\\Vigia) se quedan');
  const src = fs.readFileSync(path.join(repo, 'app', 'Puente', 'Setup.cs'), 'utf8');
  check(!/"cmd(\.exe)?"|powershell/i.test(src.slice(src.indexOf('static bool StartFinisher'), src.indexOf('static int FinishUninstall'))),
    'la copia temporal arranca sin cmd ni PowerShell');
  for (const h of helpers) try { fs.rmSync(path.join(TEMP, h), { recursive: true, force: true }); } catch { }

  // Quitar con un archivo en uso (pasa si un programa o el antivirus lo tiene abierto). El archivo queda para el
  // reinicio, y sus carpetas tienen que quedar también: antes quedaba versiones\<v>\ vacía tras reiniciar, y la
  // siguiente instalación paraba con «ya hay una carpeta … que no es de Puente».
  {
    const root2 = path.join(TEMP, 'vigia-test-' + rnd()), other = path.join(TEMP, 'vigia-test-' + rnd());
    extra.push(root2, other);
    const vdir = path.join(root2, 'versiones', '0.21.14'), busy = path.join(vdir, 'Ocupado.exe');
    fs.mkdirSync(path.join(vdir, 'wwwroot'), { recursive: true }); fs.mkdirSync(other);
    fs.copyFileSync(single, path.join(root2, 'Puente.exe'));
    fs.copyFileSync(single, busy);
    fs.writeFileSync(path.join(vdir, 'wwwroot', 'index.html'), 'x');
    fs.writeFileSync(path.join(root2, 'estado.json'), '{}');
    const env2 = { ...process.env, PUENTE_TEST_ROOT: root2, PUENTE_TEST_LOCAL: local };
    // un .exe en marcha no se puede borrar: así queda «en uso» (su candado es de otra carpeta de pruebas)
    const holder = require('child_process').spawn(busy, ['--lock-hold', '60'], { env: { ...process.env, PUENTE_TEST_ROOT: other, PUENTE_TEST_LOCAL: local }, stdio: 'ignore', windowsHide: true });
    sleep(1500);
    const pend = () => (spawnSync(single, ['--test-pending'], { encoding: 'utf8', windowsHide: true, env: env2 }).stdout || '');
    const r2 = spawnSync(path.join(root2, 'Puente.exe'), ['--uninstall', '--quiet', '--yes'], { encoding: 'utf8', windowsHide: true, env: env2, timeout: 120000 });
    check(r2.status === 0, 'quita Vigia aunque un archivo siga en uso', (r2.stdout || '') + (r2.stderr || '') + ' rc=' + r2.status);
    // la copia temporal reintenta unos 20 s y luego lo deja para el reinicio (lo último que anota es la carpeta)
    const rootTag = '[\\??\\' + root2.toLowerCase() + ']';
    for (let i = 0; i < 120 && !pend().toLowerCase().includes(rootTag); i++) sleep(500);
    sleep(1500);
    const list = pend().split(/\r?\n/).filter(Boolean).map(x => x.replace(/^\[|\]$/g, ''));
    holder.kill();
    for (let i = 0; i < 50 && holder.exitCode === null && holder.signalCode === null; i++) sleep(100);
    sleep(500);
    // el reinicio: Windows borra en orden cada archivo, y cada carpeta solo si ya quedó vacía
    for (let i = 0; i + 1 < list.length; i += 2) {
      if (list[i + 1] !== '') continue;
      const p = list[i].replace(/^\\\?\?\\/, '');
      try { if (fs.statSync(p).isDirectory()) fs.rmdirSync(p); else fs.unlinkSync(p); } catch { }
    }
    const left2 = [];
    (function walk(d) { try { for (const f of fs.readdirSync(d)) { left2.push(path.relative(root2, path.join(d, f))); walk(path.join(d, f)); } } catch { } })(root2);
    check(list.length > 0 && !fs.existsSync(root2), 'tras el reinicio no queda nada de la carpeta (tampoco sus subcarpetas vacías)', 'quedan: ' + left2.join(', ') + '\n' + list.join(' | '));
    const dup = list.filter((x, i) => i % 2 === 0 && list.indexOf(x) !== i);
    check(dup.length === 0, 'cada cosa se anota una sola vez para el reinicio', dup.join(', '));
    const helpers2 = fs.readdirSync(TEMP).filter(f => /^vigia-test-[0-9a-f]{8}$/.test(f) && !before.has(f) && ![root, local, vecina, root2, other].includes(path.join(TEMP, f)));
    for (const h of helpers2) try { fs.rmSync(path.join(TEMP, h), { recursive: true, force: true }); } catch { }
  }

  // «Desinstalar» de Configuración: --purge quita también los datos (%LOCALAPPDATA%\Vigia), y nada más
  {
    const root3 = path.join(TEMP, 'vigia-test-' + rnd()), local3 = path.join(TEMP, 'vigia-test-' + rnd());
    extra.push(root3, local3);
    fs.mkdirSync(path.join(root3, 'versiones', '0.21.14'), { recursive: true });
    const data3 = path.join(local3, 'Vigia');   // %LOCALAPPDATA%\Vigia
    fs.mkdirSync(path.join(data3, 'copias'), { recursive: true }); fs.mkdirSync(path.join(local3, 'Otra'));
    fs.writeFileSync(path.join(local3, 'Otra', 'dato.txt'), 'no se toca');
    fs.copyFileSync(single, path.join(root3, 'Puente.exe'));
    fs.writeFileSync(path.join(root3, 'versiones', '0.21.14', 'Vigia.exe'), 'vigia de mentira');
    fs.writeFileSync(path.join(root3, 'estado.json'), '{}');
    fs.writeFileSync(path.join(data3, 'settings.json'), '{}');
    fs.writeFileSync(path.join(data3, 'copias', 'copia.json'), '{}');
    const before3 = new Set(fs.readdirSync(TEMP));
    const env3 = { ...process.env, PUENTE_TEST_ROOT: root3, PUENTE_TEST_LOCAL: local3 };
    const r3 = spawnSync(path.join(root3, 'Puente.exe'), ['--uninstall', '--quiet', '--yes', '--purge'], { encoding: 'utf8', windowsHide: true, env: env3, timeout: 120000 });
    check(r3.status === 0, 'con --purge quita Vigia', (r3.stdout || '') + (r3.stderr || '') + ' rc=' + r3.status);
    let gone3 = false;
    for (let i = 0; i < 60 && !gone3; i++) { gone3 = !fs.existsSync(root3) && !fs.existsSync(data3); if (!gone3) sleep(500); }
    check(!fs.existsSync(root3), 'con --purge no queda la carpeta de Archivos de programa');
    check(!fs.existsSync(data3), 'con --purge se borran tus ajustes y copias (%LOCALAPPDATA%\\Vigia)', fs.existsSync(data3) ? fs.readdirSync(data3).join(', ') : '');
    check(fs.readFileSync(path.join(vecina, 'dato.txt'), 'utf8') === 'no se toca' && fs.readFileSync(path.join(local3, 'Otra', 'dato.txt'), 'utf8') === 'no se toca',
      'con --purge no toca otras carpetas (ni otras de %LOCALAPPDATA%)');
    for (const h of fs.readdirSync(TEMP).filter(f => /^vigia-test-[0-9a-f]{8}$/.test(f) && !before3.has(f))) try { fs.rmSync(path.join(TEMP, h), { recursive: true, force: true }); } catch { }
  }
} finally {
  for (const d of extra) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { } try { spawnSync('reg.exe', ['delete', 'HKCU\\Software\\Vigia-test\\' + path.basename(d), '/f'], { windowsHide: true }); } catch { } }
  for (const d of [root, local, vecina]) try { fs.rmSync(d, { recursive: true, force: true }); } catch { }
  try { spawnSync('reg.exe', ['delete', 'HKCU\\Software\\Vigia-test\\' + path.basename(root), '/f'], { windowsHide: true }); } catch { }
  try { fs.rmSync(work, { recursive: true, force: true }); } catch { }
}
console.log(`\ninstaller-uninstall-test: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
