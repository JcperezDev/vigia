// «Copiar detalles» de la ventana de error de Puente: lo copiado llega entero al portapapeles y sin tu carpeta de usuario.
// Sin admin y sin ventanas (Puente usa una ventana oculta). Guarda y devuelve lo que tenías en el portapapeles.
// Uso: node tools/installer-copy-test.js   (compila antes el Puente de pruebas, o usa PUENTE_TEST_EXE)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const repo = path.join(__dirname, '..');
const PT = process.env.PUENTE_TEST_EXE || path.join(repo, 'out', 'installer-test', 'Installer-test.exe');
const DOTNET = path.join(process.env.DOTNET_ROOT || path.join(process.env.USERPROFILE, '.dotnet'), 'dotnet.exe');
if (!process.env.PUENTE_TEST_EXE) {
  const b = spawnSync(DOTNET, ['build', path.join(repo, 'app', 'Puente', 'Puente.csproj'), '-c', 'Release', '-r', 'win-x64',
    '-p:PuenteTest=true', '-o', path.dirname(PT), '-v:q', '-nologo', '-nodeReuse:false'], { encoding: 'utf8', windowsHide: true });
  if (b.status !== 0) { console.error('no compiló el Puente de pruebas\n' + (b.stdout || '') + (b.stderr || '')); process.exit(2); }
}

const ps = (cmd) => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ' + cmd], { encoding: 'utf8', windowsHide: true });
const saved = ps('Get-Clipboard -Raw').stdout;

let ok = 0, fail = 0;
const check = (name, cond) => { if (cond) { ok++; console.log('OK   ' + name); } else { fail++; console.log('FAIL ' + name); } };
try {
  const r = spawnSync(PT, ['--copy-test'], { encoding: 'utf8', windowsHide: true });
  check('Puente dice que copió (exit 0)', r.status === 0);
  const clip = ps('Get-Clipboard -Raw').stdout || '';
  const norm = (s) => s.replace(/\r\n/g, '\n').trim();
  check('el portapapeles tiene exactamente lo que Puente armó', norm(clip) === norm(r.stdout || '') && norm(clip).length > 0);
  check('trae la versión del instalador y de Windows', /^Instalador de Vigia \d+\.\d+\.\d+ · Microsoft Windows/.test(clip));
  check('trae el error con su tipo', clip.includes('System.InvalidOperationException: prueba de copiar detalles'));
  const home = process.env.USERPROFILE;
  check('no trae tu carpeta de usuario (va como %USERPROFILE%)', !clip.toLowerCase().includes(home.toLowerCase()));
} finally {
  // devuelve lo que había; si estaba vacío, lo deja vacío
  const tmp = path.join(process.env.TEMP, 'puente-clip-' + process.pid + '.txt');
  fs.writeFileSync(tmp, saved || '', 'utf8');
  ps(saved ? `Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '${tmp}')` : 'Set-Clipboard -Value $null');
  fs.rmSync(tmp, { force: true });
}
console.log(`\ninstaller-copy-test: ${ok} OK, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
