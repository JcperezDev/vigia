// Pruebas del instalador sin administrador: (1) sigue entero aunque su propio .exe se mueva a mitad (así caía
// Puente 2.0.11 al pasar de Puente.exe a Vigia-Setup.exe: «System.Text.Encodings.Web» no encontrado al escribir el
// diario) y (2) «Reportar» arma un aviso de GitHub Issues con el error, sin la carpeta ni el nombre del usuario.
//
//   node tools/installer-error-test.js
//
// Compila el Puente de pruebas como se publica (un solo .exe comprimido y recortado) en %TEMP%. Sale con 1 si algo falla.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const DOTNET = path.join(process.env.DOTNET_ROOT || path.join(process.env.USERPROFILE, '.dotnet'), 'dotnet.exe');
const work = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'vigia-errtest-'));
let ok = 0, fail = 0;
function check(c, what, extra) {
  if (c) { ok++; console.log('OK   ' + what); }
  else { fail++; console.log('FAIL ' + what + (extra ? '\n       ' + String(extra).trim().split('\n').slice(0, 6).join('\n       ') : '')); }
}
const run = (exe, args, env = {}) => { const r = spawnSync(exe, args, { encoding: 'utf8', timeout: 120000, windowsHide: true, cwd: path.dirname(exe), env: { ...process.env, ...env } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };

try {
  const pub = path.join(work, 'pub');
  const b = spawnSync(DOTNET, ['publish', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64', '-p:PuenteTest=true',
    '-o', pub, '-v:q', '-nologo', '-nodeReuse:false'], { encoding: 'utf8', windowsHide: true });
  if (b.status !== 0) { console.error('no compiló el Puente de pruebas\n' + b.stdout + b.stderr); process.exit(2); }
  const built = path.join(pub, 'Installer-test.exe');

  console.log('--- su propio .exe cambia a mitad');
  for (const mode of ['control', 'arreglo']) {
    const d = path.join(work, mode); fs.mkdirSync(d);
    const exe = path.join(d, 'Puente.exe'); fs.copyFileSync(built, exe);
    const r = run(exe, ['--self-move-test', path.join(d, 'Vigia-Setup.exe')], mode === 'control' ? { PUENTE_TEST_NO_PRELOAD: '1' } : {});
    if (mode === 'control') check(r.code !== 0, 'control: sin cargar todo al empezar, cae al mover su .exe (como 2.0.11)', r.out);
    else check(r.code === 0 && /siguió entero/.test(r.out), 'con todo cargado al empezar, sigue entero tras mover su .exe', r.out);
    check(fs.existsSync(path.join(d, 'Vigia-Setup.exe')) && !fs.existsSync(exe), mode + ': el .exe sí se movió (la prueba hace lo que dice)');
  }

  console.log('--- Reportar');
  const out = path.join(work, 'url.txt');
  const r = run(built, ['--report-test', out]);
  const url = r.code === 0 ? fs.readFileSync(out, 'utf8').replace(/^\uFEFF/, '') : '';
  const u = url ? new URL(url) : null;
  check(u && u.origin + u.pathname === 'https://github.com/JcperezDev/vigia/issues/new', 'abre un aviso nuevo en GitHub Issues de Vigia', url.slice(0, 200) || r.out);
  const title = u ? u.searchParams.get('title') || '' : '', body = u ? u.searchParams.get('body') || '' : '';
  const ver = /<Version>([\d.]+)<\/Version>/.exec(fs.readFileSync(path.join(repo, 'app', 'Puente', 'Puente.csproj'), 'utf8'))[1];
  check(title === `Instalador ${ver}: IOException`, 'el título dice la versión del instalador y el tipo de error', title);
  check(/error de prueba para Reportar/.test(body) && /Instalador de Vigia [\d.]+ · .*Windows/.test(body), 'el texto trae el error y la versión de Windows', body.slice(0, 300));
  check(url.length <= 7000, 'la dirección cabe en lo que aceptan GitHub y los navegadores (≤ 7000)', url.length);
  const home = os.homedir(), user = os.userInfo().username;
  check(!body.toLowerCase().includes(home.toLowerCase()) && !body.toLowerCase().includes(home.replace(/\\/g, '/').toLowerCase()),
    'no sale la carpeta del usuario (ni con \\ ni con /)', body.split('\n').filter(l => l.toLowerCase().includes(user.toLowerCase())).slice(0, 3).join('\n'));
  check(/%USERPROFILE%/.test(body), 'la carpeta del usuario va como %USERPROFILE%');

  console.log('--- en el código');
  const prog = fs.readFileSync(path.join(repo, 'app', 'Puente', 'Program.cs'), 'utf8');
  check(/^\s+for \(var note = "";\s*Ui\.Choose\("No se pudo terminar", why \+ note, "Reportar", "Copiar detalles", "Cerrar"\)/m.test(prog), 'la ventana de error ofrece Reportar, Copiar detalles y Cerrar');
  const open = /static bool OpenReport[\s\S]*?\r?\n    }\r?\n/.exec(prog)?.[0] || '';
  const asUser = /static bool OpenAsShellUser[\s\S]*?\r?\n    }\r?\n/.exec(prog)?.[0] || '';
  check(/if \(!Native\.IsAdmin\)/.test(open) && /return OpenAsShellUser\(url\)/.test(open) && /Native\.RunAsShellUser\(explorer/.test(asUser) && !/UseShellExecute/.test(asUser),
    'con permisos de administrador, el navegador se abre como la persona del escritorio, no elevado', open.slice(0, 300));
  check(/LastShellError/.test(asUser), 'si no se puede abrir, el registro dice por qué');
  check(/OpenReport\(e\)[\s\S]{0,200}Ui\.Copy\(Details\(e\)\)[\s\S]{0,40}Copié los detalles/.test(prog), 'si el navegador no abre, los detalles se copian solos');
  check(/^\s+LoadAllNow\(\);/m.test(prog) && prog.indexOf('LoadAllNow();') < prog.indexOf('BadArgs(args) is string bad'), 'Main carga todo antes de hacer nada');
  const setup = fs.readFileSync(path.join(repo, 'app', 'Puente', 'Setup.cs'), 'utf8');
  const retire = /static void RetireOldName\(\)[\s\S]*?\r?\n    }\r?\n/.exec(setup)?.[0] || '';
  check(retire && !/File\.Move\(/.test(retire), 'el Puente.exe viejo que está corriendo no se renombra a mitad', retire);
} finally {
  try { fs.rmSync(work, { recursive: true, force: true }); } catch { }
}
console.log(`\n${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
